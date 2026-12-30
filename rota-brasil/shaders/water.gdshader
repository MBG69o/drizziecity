shader_type spatial;
render_mode cull_disabled, depth_draw_always, specular_schlick_ggx;
uniform sampler2D nm : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D foam_t : filter_linear_mipmap, repeat_enable;
#ifndef LEVE
uniform sampler2D screen : hint_screen_texture, filter_linear_mipmap, repeat_disable;
uniform sampler2D depth_t : hint_depth_texture, filter_nearest, repeat_disable;
#endif
uniform sampler2D refl : source_color, filter_linear, repeat_disable;
uniform float use_refl=0.; uniform vec3 deep : source_color=vec3(.012,.07,.085); uniform vec3 shallow : source_color=vec3(.06,.26,.24); uniform float waves=0.; uniform float flow=0.; uniform float murk=.22;
global uniform vec3 world_off; global uniform float rain; global uniform vec3 wind; global uniform float night;
varying vec3 wp;
vec3 gerst(vec2 p,vec2 d,float L,float a,float sp){ float k=6.2832/L; float f=k*(dot(d,p)-sp*TIME); return vec3(d.x*a*cos(f),a*sin(f),d.y*a*cos(f)); }
void vertex(){
	wp=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz; vec2 p=wp.xz+world_off.xz;
	if(waves>0.){ float fd=smoothstep(900.,80.,distance(wp,CAMERA_POSITION_WORLD)); vec3 o=gerst(p,vec2(.8,.6),34.,.32,5.)+gerst(p,vec2(-.4,.92),19.,.16,4.)+gerst(p,vec2(.97,-.2),11.,.07,3.); o*=waves*fd; VERTEX+=o; wp+=o; }
}
#ifdef LEVE
void fragment(){ // versao leve: sem ler a tela nem a profundidade
	vec2 p=wp.xz+world_off.xz; float t=TIME; vec2 fl=UV2*flow; vec3 n1=texture(nm,p*.045+vec2(t*.018,t*.011)+fl*t*.05).xyz*2.-1., n2=texture(nm,p*.13-vec2(t*.021,-t*.026)+fl*t*.12).xyz*2.-1.;
	float d=length(VERTEX); vec2 nn=(n1.xy*.6+n2.xy*.5)*(.32+.25*waves+.3*rain)/(1.+d*.004); vec3 vn=normalize((VIEW_MATRIX*vec4(normalize(vec3(nn.x,1.,nn.y)),0.)).xyz); float F=.02+.98*pow(1.-clamp(dot(vn,VIEW),0.,1.),5.);
	float foam=smoothstep(.36,.6,wp.y)*waves*texture(foam_t,p*.12+vec2(t*.02,0.)).r*.5; ALBEDO=vec3(foam)*.8; EMISSION=mix(deep,shallow,.35)*mix(1.,.06,night)*(1.-F); ROUGHNESS=.08; SPECULAR=.5; NORMAL=vn; ALPHA=mix(.86,1.,F);
}
#else
void fragment(){
	vec2 p=wp.xz+world_off.xz; float t=TIME; vec2 fl=UV2*flow;
	vec3 n1=texture(nm,p*.045+vec2(t*.018,t*.011)+fl*t*.05).xyz*2.-1., n2=texture(nm,p*.13-vec2(t*.021,-t*.026)+fl*t*.12).xyz*2.-1., n3=texture(nm,p*.012+vec2(-t*.006,t*.004)).xyz*2.-1.;
	float dist=length(VERTEX); float att=1./(1.+dist*.004); vec2 nn=(n1.xy*.55+n2.xy*.45+n3.xy*.6)*(.32+.25*waves+.3*rain)*att; vec3 N=normalize(vec3(nn.x,1.,nn.y));
	vec3 vn=normalize((VIEW_MATRIX*vec4(N,0.)).xyz); float cosv=clamp(dot(vn,VIEW),0.,1.); float F=.02+.98*pow(1.-cosv,5.);
	// profundidade da agua
	float dz=texture(depth_t,SCREEN_UV).r; vec4 up=INV_PROJECTION_MATRIX*vec4(SCREEN_UV*2.-1.,dz,1.); float th=max(0.,-up.z/up.w-dist*abs(VERTEX.z)/max(dist,.01)); th=max(0.,-(up.z/up.w)+VERTEX.z);
	vec2 off=nn*clamp(th*.35,0.,1.)*.16/(1.+dist*.02);
	float d2=texture(depth_t,SCREEN_UV+off).r; vec4 u2=INV_PROJECTION_MATRIX*vec4((SCREEN_UV+off)*2.-1.,d2,1.); if(-(u2.z/u2.w)+VERTEX.z<0.) off=vec2(0.); else th=max(0.,-(u2.z/u2.w)+VERTEX.z);
	// refracao com dispersao cromatica: cada comprimento de onda tem um indice (Cauchy)
	vec3 rf=vec3(textureLod(screen,SCREEN_UV+off*.90,0.).r,textureLod(screen,SCREEN_UV+off,0.).g,textureLod(screen,SCREEN_UV+off*1.12,0.).b);
	vec3 tr=exp(-th*murk*vec3(2.4,1.,.85)); float ca=pow(texture(foam_t,p*.09+n1.xy*.06+t*.012).r+texture(foam_t,p*.11-n2.xy*.05-t*.01).r,2.)*exp(-th*.5)*(1.-night);
	vec3 body=mix(deep,shallow,exp(-th*.22))*mix(1.,.06,night); vec3 under=rf*(1.+ca*.8)*tr+body*(1.-tr);
	float ft=texture(foam_t,p*.12+vec2(t*.02,0.)+n1.xy*.04).r; float foam=smoothstep(.9,.0,th)*smoothstep(.12,.5,ft+.35*sin(th*5.-t*1.6))*(.35+.65*waves); foam+=smoothstep(.36,.6,wp.y)*waves*ft*.5;
	vec3 pr=texture(refl,vec2(1.-SCREEN_UV.x,SCREEN_UV.y)+vec2(-nn.x,nn.y)*.13).rgb;
	ALBEDO=vec3(foam)*.8; EMISSION=under*(1.-F)*(1.-foam*.8)+pr*F*use_refl*(1.-foam); SPECULAR=.5*(1.-use_refl*.6); ROUGHNESS=mix(.045,.7,foam)+.12*(1.-att); NORMAL=vn; 
	ALPHA=clamp(th*9.,0.,1.);
}
#endif

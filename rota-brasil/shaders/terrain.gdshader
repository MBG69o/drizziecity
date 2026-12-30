shader_type spatial;
render_mode cull_back, diffuse_burley, specular_schlick_ggx;
uniform sampler2DArray alb : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2DArray nrh : filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D macro : filter_linear_mipmap, repeat_enable;
global uniform float wetness; global uniform vec3 world_off; uniform vec3 refl_o=vec3(0.,-1e4,0.); uniform vec3 refl_n=vec3(0.,1.,0.);
varying vec3 wp; varying vec3 wn; varying vec4 wa; varying vec2 wb;
void vertex(){
	wp=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz; wn=NORMAL; wa=COLOR; wb=UV2;
	// passe de reflexo planar: descarta tudo abaixo do espelho (agua ou pista)
	if((CAMERA_VISIBLE_LAYERS & 0x80000u)!=0u && dot(wp-refl_o,refl_n)<-.6) VERTEX=vec3(0./0.);
}
void add(float l,float w,vec2 uv,vec2 dx,vec2 dy,inout vec3 c,inout vec4 n,inout float s){
	if(w<.03) return;
	vec4 t=textureGrad(nrh,vec3(uv,l),dx,dy); float k=w*(.35+t.a*1.3); k*=k; // mistura por altura
	c+=textureGrad(alb,vec3(uv,l),dx,dy).rgb*k; n+=t*k; s+=k;
}
#ifdef LEVE
void soma(float l,float w,vec2 uv,vec2 dx,vec2 dy,inout vec3 c,inout float s){ if(w<.2) return; c+=textureGrad(alb,vec3(uv,l),dx,dy).rgb*w; s+=w; }
void fragment(){ // versao leve: so as camadas fortes, sem relevo fino
	vec2 p=wp.xz+world_off.xz; vec3 N=normalize(wn); vec2 uv=p*.22; vec2 dx=dFdx(wp.xz)*.22, dy=dFdy(wp.xz)*.22; vec3 m=texture(macro,p*.0043).rgb;
	float rock=smoothstep(.16,.34,1.-N.y+(m.g-.5)*.12); float k=1.-rock; vec3 c=vec3(0.); float s=1e-4;
	soma(0.,wa.r*k*(.55+m.b*.9),uv,dx,dy,c,s); soma(1.,wa.g*k*(.55+(1.-m.b)*.9),uv,dx,dy,c,s); soma(2.,wa.b*k,uv,dx,dy,c,s); soma(3.,wa.a,uv*.7,dx*.7,dy*.7,c,s); soma(5.,wb.x*k,uv,dx,dy,c,s); soma(6.,wb.y*k,uv*.55,dx*.55,dy*.55,c,s); soma(4.,rock*(1.-wa.a),uv*.45,dx*.45,dy*.45,c,s);
	c=s<.05?textureGrad(alb,vec3(uv,0.),dx,dy).rgb:c/s; ALBEDO=c*mix(.74,1.2,m.g)*mix(1.,.62,wetness); ROUGHNESS=mix(.95,.5,wetness); SPECULAR=.25;
}
#else
void fragment(){
	vec2 p=wp.xz+world_off.xz; vec3 N=normalize(wn); float dist=length(VERTEX);
	vec2 uv=p*.22; vec2 dx=dFdx(wp.xz)*.22, dy=dFdy(wp.xz)*.22;
	vec3 m=texture(macro,p*.0017).rgb; vec3 m2=texture(macro,p*.013).rgb;
	float slope=1.-N.y; float rock=smoothstep(.16,.34,slope+(m2.g-.5)*.12);
	vec3 c=vec3(0.); vec4 n=vec4(0.); float s=1e-4; float keep=1.-rock;
	add(0.,wa.r*keep*(.55+m2.b*.9),uv,dx,dy,c,n,s); add(1.,wa.g*keep*(.55+(1.-m2.b)*.9),uv,dx,dy,c,n,s);
	add(2.,(wa.b+smoothstep(.62,.8,m2.g)*.35*(wa.g+wa.r*.4))*keep,uv,dx,dy,c,n,s); add(3.,wa.a,uv*.7,dx*.7,dy*.7,c,n,s);
	add(5.,wb.x*keep,uv,dx,dy,c,n,s); add(6.,wb.y*keep,uv*.55,dx*.55,dy*.55,c,n,s); add(4.,rock*(1.-wa.a),uv*.45,dx*.45,dy*.45,c,n,s);
	c/=s; n/=s;
	c*=mix(.78,1.24,m.g)*mix(.86,1.14,m2.r); // quebra a repeticao
	float far=smoothstep(60.,500.,dist);
	vec2 d=(n.xy*2.-1.)*mix(1.25,.25,far); N=normalize(N+vec3(d.x,0.,d.y));
	float wet=wetness*(1.-far*.4); float pud=smoothstep(.55,.35,n.a)*smoothstep(.985,.999,wn.y)*wet;
	ALBEDO=c*mix(1.,.62,wet); ROUGHNESS=mix(mix(n.b,.98,far*.5),.12,max(pud,wet*.35)); SPECULAR=mix(.28,.5,wet); AO=mix(.62,1.,n.a); AO_LIGHT_AFFECT=.25;
	NORMAL=normalize((VIEW_MATRIX*vec4(mix(N,vec3(0.,1.,0.),pud*.9),0.)).xyz);
}
#endif

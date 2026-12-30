shader_type spatial;
render_mode cull_back, diffuse_burley;
uniform sampler2D alb : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D nrh : filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2DArray talb : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D macro : filter_linear_mipmap, repeat_enable;
uniform sampler2D refl : source_color, filter_linear, repeat_disable; uniform float use_refl=0.; uniform vec3 refl_o=vec3(0.); uniform vec3 refl_n=vec3(0.,1.,0.);
global uniform float wetness; global uniform float rain; global uniform vec3 world_off;
varying vec3 wp; varying vec3 wn; varying float fadem;
void vertex(){ wp=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz; wn=NORMAL; fadem=COLOR.r; }
float band(float x,float c,float w){ float a=fwidth(x)+.004; return smoothstep(w+a,w-a,abs(x-c)); }
void fragment(){
	float x=UV.x, y=UV.y, hw=UV2.x; int t=int(UV2.y+.5); vec2 p=wp.xz+world_off.xz; float ax=abs(x);
	vec4 n=texture(nrh,p*.31); vec3 c=texture(alb,p*.31).rgb; vec3 m=texture(macro,p*.011).rgb; vec3 mm=texture(macro,p*.07).rgb;
	float edge=smoothstep(hw-.15+(mm.g-.5)*.5,hw+.35+(mm.g-.5)*.5,ax);
	float mark=0.; vec3 mc=vec3(.82,.82,.78);
	float wear=smoothstep(.25,.5,mm.b+n.a*.35);
	float dirt=0.;
	if(t==3){ c=texture(talb,vec3(p*.2,2.)).rgb*mix(.85,1.15,m.g); dirt=1.; float tr=band(ax,1.35,.45); c*=1.-.16*tr; edge=0.; }
	else {
		float lane=t==1?3.6:hw; float lx=t==1?mod(ax-1.2,3.6)-1.8:ax-hw*.5; // trilha de pneus
		float tr=exp(-pow((abs(lx)-.95)*2.6,2.)); c*=1.-.2*tr*(.6+.4*m.g); c*=mix(.82,1.16,m.r);
		float patch_=step(.80,texture(macro,floor(vec2(x*.28,y*.06))*.173).g); c=mix(c,c*.66,patch_*.7);
#ifndef LEVE
		float ck=abs(texture(macro,p*.019+m.rg*.05).r-.47); float selo=smoothstep(.013,.006,ck)*smoothstep(.42,.62,m.b+mm.r*.3); c=mix(c,vec3(.022),selo*.75); n.b=mix(n.b,.42,selo); // trincas seladas com piche
#endif
		if(t==0){ mark=max(mark,band(ax,hw-.35,.07)); float sec=step(.45,fract(y/420.)); float solid=band(ax,.14,.055); float dash=band(x,0.,.07)*step(fract(y/12.),.34); float ce=mix(dash,solid,sec); mark=max(mark,ce); mc=mix(mc,vec3(.86,.58,.07),step(ax,.6)); }
		if(t==1){ mark=max(band(ax,1.25,.07),band(ax,8.45,.07)); mark=max(mark,band(ax,4.85,.07)*step(fract(y/12.),.34)); mc=mix(mc,vec3(.86,.58,.07),step(ax,1.6)); }
		if(t==2||t==4){ mark=band(x,0.,.06)*step(fract(y/6.),.4); mc=vec3(.86,.58,.07); }
		// olho de gato
		if(t<2){ float cat=band(ax,t==0?0.:4.85,.055)*band(fract(y/12.)*12.,8.,.055); mark=max(mark,cat); c=mix(c,vec3(.9,.6,.1),cat); EMISSION=vec3(.5,.35,.05)*cat*fadem; }
		mark*=wear*fadem*(1.-edge); c=mix(c,mc,mark*.88);
	}
	bool walk=(t==2||t==4)&&ax>hw+.05;
	if(walk){ vec2 g=abs(fract(vec2(x,y)*.66)-.5); float j=smoothstep(.46,.5,max(g.x,g.y)); c=mix(vec3(.5,.49,.47)*mix(.8,1.1,mm.g),vec3(.25),j*.7); }
	else if(t!=3){ vec3 so=mix(texture(talb,vec3(p*.22,7.)).rgb,texture(talb,vec3(p*.22,2.)).rgb,smoothstep(hw+.8,hw+3.5,ax)); c=mix(c,so,edge); }
	// bump mapping a partir do mapa de altura (sem tangentes)
	vec2 b=(n.xy*2.-1.)*(1.1-mark*.5); vec3 N=normalize(normalize(wn)+vec3(b.x,0.,b.y)*.8);
	float low=smoothstep(.62,.42,m.g*.6+mm.g*.25+n.a*.2+(dirt>0.?-.05:0.)); float pud=low*smoothstep(.35,.9,wetness)*(1.-edge*.6);
#ifdef LEVE
	vec2 rp=vec2(0.); float ring=0.;
#else
	float tt=TIME*3.; vec2 rp=fract(p*1.7+floor(tt)*vec2(.37,.71))-.5; float rr=length(rp); float ring=sin((rr-fract(tt)*.5)*60.)*exp(-pow((rr-fract(tt)*.5)*14.,2.))*rain*pud;
#endif
	N=normalize(mix(N,vec3(0.,1.,0.),pud*.96)+vec3(rp.x,0.,rp.y)*ring*1.4);
	ALBEDO=c*mix(1.,.52,wetness*(walk?.6:1.))*mix(1.,.72,pud); ROUGHNESS=mix(mix(n.b,.55,mark*.5),mix(.34,.03,pud),wetness); SPECULAR=mix(.32,.55,wetness); METALLIC=0.; AO=mix(.75,1.,n.a);
	NORMAL=normalize((VIEW_MATRIX*vec4(N,0.)).xyz);
#ifndef LEVE
	if(use_refl>.01&&wetness>.2){ // reflexo planar no asfalto molhado: espelho nas pocas, borrado na pelicula de agua
		float fit=smoothstep(.55,.12,abs(dot(wp-refl_o,refl_n))); float F=.03+.97*pow(1.-clamp(dot(NORMAL,VIEW),0.,1.),5.); float film=1.-pud; vec2 u=vec2(1.-SCREEN_UV.x,SCREEN_UV.y)+vec2(-(N.x-wn.x),N.z-wn.z)*mix(.05,.09,pud); vec3 pr=vec3(0.);
		for(int i=0;i<5;i++) pr+=texture(refl,clamp(u+vec2(0.,(float(i)-2.)*.016*film),vec2(.002),vec2(.998))).rgb*.2;
		float k=fit*use_refl*wetness*mix(.55,1.,pud)*(walk?.5:1.)*(1.-edge*.7); EMISSION+=pr*F*k; SPECULAR*=1.-k*.85; ALBEDO*=1.-F*k; }
#endif
}

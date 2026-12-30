shader_type spatial;
// predio modular: caixa unitaria escalada; INSTANCE_CUSTOM = largura, altura, profundidade, semente. Janelas com interior falso por raycast (interior mapping)
global uniform float night; global uniform float wetness; uniform sampler2D macro : repeat_enable, filter_linear_mipmap;
varying vec3 lp; varying vec3 ln; varying vec4 cu; varying vec3 vdir;
float h1(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
void vertex(){ cu=INSTANCE_CUSTOM; lp=VERTEX*cu.xyz; ln=NORMAL; vec3 cam=(inverse(MODEL_MATRIX)*vec4(CAMERA_POSITION_WORLD,1.)).xyz*cu.xyz; vdir=lp-cam; }
void fragment(){
	float sd=cu.w; bool side=abs(ln.x)>.5; bool top=ln.y>.5; vec2 u=vec2(side?lp.z:lp.x,lp.y); float W=side?cu.z:cu.x;
	vec3 pal[7]=vec3[](vec3(.80,.77,.70),vec3(.62,.60,.57),vec3(.74,.62,.48),vec3(.55,.62,.66),vec3(.83,.80,.76),vec3(.66,.44,.34),vec3(.36,.40,.44));
	vec3 wall=pal[int(fract(sd*7.13)*6.99)]; bool glassy=fract(sd*3.77)>.72; float fh=3.1; float ww=glassy?1.5:mix(2.4,3.6,fract(sd*5.3));
	float nW=max(1.,floor(W/ww)); ww=W/nW; vec2 g=vec2((u.x+W*.5)/ww,u.y/fh); vec2 id=floor(g), f=fract(g); float gr=texture(macro,u*.05).g;
	vec2 lo=glassy?vec2(.03,.05):vec2(.2,.3), hi=glassy?vec2(.97,.93):vec2(.8,.86); if(!glassy&&fract(sd*11.)>.5){ lo.x=.1; hi.x=.9; }
	vec2 aa=fwidth(g)+.002; vec2 w=smoothstep(lo-aa,lo+aa,f)*smoothstep(hi+aa,hi-aa,f); float win=w.x*w.y; if(top) win=0.;
	bool gf=u.y<fh*1.35; float fade=smoothstep(.9,.25,max(aa.x,aa.y)); 
	vec3 c=wall*mix(.78,1.08,gr); float slab=smoothstep(.93,.96,f.y)*(glassy?0.:1.); c=mix(c,c*.72,slab); if(gf&&!top) c=mix(c,vec3(.24,.23,.22),.6);
	c*=mix(.7,1.,smoothstep(0.,6.,u.y)); if(top) c=vec3(.42,.41,.39)*mix(.7,1.1,gr);
	float r=h1(vec3(id,sd*91.)); vec3 rd=normalize(side?vec3(vdir.z,vdir.y,abs(vdir.x)):vec3(vdir.x,vdir.y,abs(vdir.z))); vec3 em=vec3(0.); vec3 gc=vec3(.02,.03,.035);
#ifdef LEVE
	if(win>.01){ em=mix(vec3(1.,.72,.42),vec3(.75,.88,1.),step(.75,r))*step(.68,h1(vec3(id*1.7,sd*13.)))*night*mix(.28,.5,fade)*(.5+.5*r); gc=mix(vec3(.05,.07,.085),vec3(.10,.10,.09),r); }
#else
	if(win>.01&&fade>.05){ // sala: cruza raio com as paredes internas
		vec3 room=vec3(ww,fh,4.); vec3 ro=vec3(f.x*ww,f.y*fh,0.); vec3 t3=vec3(((rd.x>0.?room.x:0.)-ro.x)/rd.x,((rd.y>0.?room.y:0.)-ro.y)/rd.y,room.z/max(rd.z,.001)); float t=min(t3.x,min(t3.y,t3.z)); vec3 h=ro+rd*t;
		vec3 rc=mix(vec3(.55,.5,.42),vec3(.4,.46,.52),r); if(t==t3.y) rc*=rd.y<0.?.35:1.25; if(t==t3.x) rc*=.7; if(t==t3.z&&h.y<1.1+r&&h.x>ww*.3) rc*=.35; float cur=step(f.x,lo.x+(hi.x-lo.x)*r*.6); rc=mix(rc,vec3(.75,.7,.62),cur*.8);
		float lit=step(.52,h1(vec3(id*1.7,sd*13.))); em=rc*lit*night*mix(vec3(1.,.72,.42),vec3(.75,.88,1.),step(.75,r))*1.7; gc=rc*.10; }
	else if(win>.01) em=vec3(.5,.36,.2)*night*.5;
#endif
	ALBEDO=mix(c,gc,win); EMISSION=em*win; ROUGHNESS=mix(.86-.35*wetness,.06,win); METALLIC=mix(0.,glassy?.55:.15,win); SPECULAR=mix(.3,.7,win);
	// relevo das molduras
	vec2 e=vec2(smoothstep(lo.x-aa.x*2.,lo.x,f.x)-smoothstep(hi.x,hi.x+aa.x*2.,f.x),smoothstep(lo.y-aa.y*2.,lo.y,f.y)-smoothstep(hi.y,hi.y+aa.y*2.,f.y)); AO=mix(1.,.6,win*(1.-smoothstep(hi.y-.18,hi.y,f.y)*0.)*smoothstep(hi.y-.25,hi.y,f.y)); AO_LIGHT_AFFECT=.7;
}

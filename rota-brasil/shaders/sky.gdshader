shader_type sky;
uniform sampler2D s_dawn : filter_linear, repeat_enable; uniform sampler2D s_noon : filter_linear, repeat_enable; uniform sampler2D s_sunset : filter_linear, repeat_enable; uniform sampler2D s_storm : filter_linear, repeat_enable;
uniform vec4 w=vec4(0.,1.,0.,0.); uniform float night=0.; uniform float rot=0.; uniform vec3 sun=vec3(0.,1.,0.); uniform float rainbow=0.; uniform float expo=1.; uniform vec3 haze=vec3(.6,.7,.8);
float h(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,45.164)))*43758.5453); }
// tira o verde do ceu baixo: azul e laranja misturam em malva, nao em oliva
vec3 warm(vec3 q){ q.g=min(q.g,mix(q.g,(q.r+q.b)*.5,.9)); return q*vec3(1.05,.95,1.16); }
void sky(){
	float limpo=max(0.,1.-w.w*1.12); vec3 d=EYEDIR; vec2 uv=vec2(atan(d.x,-d.z)/6.28318+.5+rot,acos(clamp(d.y,-1.,1.))/3.14159); vec3 c=vec3(0.);
	if(w.x>.01) c+=warm(textureLod(s_dawn,uv,0.).rgb)*w.x; if(w.y>.01) c+=textureLod(s_noon,uv,0.).rgb*w.y; if(w.z>.01) c+=warm(textureLod(s_sunset,uv,0.).rgb)*w.z; if(w.w>.01) c+=textureLod(s_storm,uv,0.).rgb*w.w;
	float l=dot(c,vec3(.3,.5,.2)); c=mix(c,vec3(.008,.014,.035)+l*vec3(.012,.016,.028),night);
	if(night>.05&&d.y>0.){ vec3 q=d*190.; vec3 i=floor(q); float s=h(i); float st=smoothstep(.9975,1.,s)*smoothstep(.5,.1,length(fract(q)-.5)); float mw=exp(-pow(dot(d,normalize(vec3(.5,.35,.8)))*3.2,2.)); c+=(st*vec3(1.3,1.35,1.6)+mw*vec3(.012,.012,.02)*(1.+h(floor(d*60.))*.5))*night*limpo*smoothstep(0.,.2,d.y); vec3 m=normalize(vec3(-sun.x,abs(sun.y)+.15,-sun.z)); float dm=dot(d,m); c+=(smoothstep(.99955,.9997,dm)*vec3(3.,3.,2.7)+pow(max(dm,0.),700.)*vec3(.2,.22,.3))*night*limpo; }
	float sd=dot(d,sun); if(!AT_CUBEMAP_PASS) c+=smoothstep(.99985,.99994,sd)*vec3(60.,48.,34.)*limpo*(1.-night)*step(-.01,d.y); c+=pow(max(sd,0.),350.)*vec3(3.,2.1,1.2)*limpo*(1.-night);
	// arco-iris: dispersao da luz nas gotas, 40.5 a 42.4 graus do ponto antissolar
	if(rainbow>.01){ float a=degrees(acos(clamp(dot(d,-sun),-1.,1.))); vec3 k=vec3(exp(-pow((a-42.4)*.95,2.)),exp(-pow((a-41.5)*.95,2.)),exp(-pow((a-40.6)*.95,2.))); vec3 k2=vec3(exp(-pow((a-50.4)*.6,2.)),exp(-pow((a-51.8)*.6,2.)),exp(-pow((a-53.2)*.6,2.)))*.3; c+=(k+k2)*rainbow*.35*smoothstep(-.02,.1,d.y); }
	c=mix(c,haze,smoothstep(.10,-.02,d.y)*.85); COLOR=c*expo;
}

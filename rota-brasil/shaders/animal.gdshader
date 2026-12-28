shader_type spatial;
// gado e capivaras: andam devagar, balancam pernas, pastam (animacao no vertice, milhares por draw call)
uniform vec3 c1 : source_color=vec3(.82,.78,.7); uniform vec3 c2 : source_color=vec3(.35,.2,.12); uniform float legh=.62; varying float k; varying vec3 lp;
void vertex(){ float ph=INSTANCE_CUSTOM.x*6.283; k=INSTANCE_CUSTOM.y; float cyc=sin(TIME*.16+ph); float walk=smoothstep(.1,.5,cyc); float graze=smoothstep(-.1,-.5,cyc); lp=VERTEX;
	float side=sign(VERTEX.x)*sign(VERTEX.z); if(VERTEX.y<legh) VERTEX.z+=sin(TIME*4.2+ph+side*1.57)*(legh-VERTEX.y)*.38*walk; else VERTEX.y+=abs(sin(TIME*4.2+ph))*.02*walk;
	if(VERTEX.z<-legh*1.1){ float t=(-VERTEX.z-legh*1.1); VERTEX.y-=t*graze*1.35*legh*1.4; VERTEX.x+=sin(TIME*.7+ph)*t*.18; }
	if(VERTEX.z>legh*1.55) VERTEX.x+=sin(TIME*2.3+ph)*.10; }
void fragment(){ float n=sin(lp.x*7.+k*40.)+sin(lp.z*5.+k*70.)+sin(lp.y*6.+k*20.); vec3 c=mix(c1,c2,step(.62,k)); c=mix(c,mix(c2*.4,c1,step(.62,k)),smoothstep(.9,1.1,n)*step(.35,k)); ALBEDO=c*mix(.7,1.05,smoothstep(.2,1.4,lp.y)); ROUGHNESS=.85; SPECULAR=.2; }

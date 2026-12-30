shader_type canvas_item;
// acabamento de cinema: raios de sol, desfoque radial de velocidade, aberracao cromatica, vinheta e granulado
uniform sampler2D screen : hint_screen_texture, filter_linear, repeat_disable; uniform float blur=0.; uniform float ca=.0012; uniform float vig=.32; uniform float grain=.018; uniform float fade=0.;
uniform vec2 sol=vec2(.5); uniform float raios=0.; uniform vec3 raio_cor=vec3(1.,.8,.55);
void fragment(){ vec2 u=SCREEN_UV; vec2 d=u-vec2(.5,.52); float r=length(d*vec2(1.5,1.)); vec3 c=vec3(0.); float rnd=fract(sin(dot(FRAGCOORD.xy,vec2(12.9,78.2)))*43758.5);
	if(blur>.002){ float k=blur*smoothstep(.28,.95,r); float j=rnd*.125; for(int i=0;i<8;i++){ float s=1.-k*(float(i)*.125+j); c+=texture(screen,vec2(.5,.52)+d*s).rgb; } c*=.125; } else c=texture(screen,u).rgb;
	float q=ca*r*r*4.; c.r=mix(c.r,texture(screen,u+d*q).r,.7); c.b=mix(c.b,texture(screen,u-d*q).b,.7);
	if(raios>.01){ // luz volumetrica em tela: caminha ate o sol somando o ceu claro; o que tapa o sol deixa sombra no ar
		vec2 st=(sol-u)*.075; vec2 p=u+st*rnd; float s=0., w=1.; for(int i=0;i<12;i++){ vec3 a=texture(screen,p).rgb; vec2 b=smoothstep(vec2(0.),vec2(.04),p)*smoothstep(vec2(1.),vec2(.96),p); s+=smoothstep(.80,1.,dot(a,vec3(.35,.45,.2)))*w*b.x*b.y; w*=.9; p+=st; }
		vec3 l=raio_cor*s*.14*raios*smoothstep(1.15,.05,length((sol-u)*vec2(1.6,1.))); c+=l*.62*(1.-c*.85); }
	c*=1.-vig*smoothstep(.45,1.15,r); c+=(fract(sin(dot(FRAGCOORD.xy+fract(TIME)*91.,vec2(12.9898,78.233)))*43758.5453)-.5)*grain; COLOR=vec4(c*(1.-fade),1.); }

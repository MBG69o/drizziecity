shader_type canvas_item;
// acabamento de cinema: desfoque radial de velocidade, aberracao cromatica, vinheta e granulado
uniform sampler2D screen : hint_screen_texture, filter_linear, repeat_disable; uniform float blur=0.; uniform float ca=.0012; uniform float vig=.32; uniform float grain=.018; uniform float fade=0.;
void fragment(){ vec2 u=SCREEN_UV; vec2 d=u-vec2(.5,.52); float r=length(d*vec2(1.5,1.)); vec3 c=vec3(0.);
	if(blur>.002){ float k=blur*smoothstep(.28,.95,r); float j=fract(sin(dot(FRAGCOORD.xy,vec2(12.9,78.2)))*43758.5)*.125; for(int i=0;i<8;i++){ float s=1.-k*(float(i)*.125+j); c+=texture(screen,vec2(.5,.52)+d*s).rgb; } c*=.125; } else c=texture(screen,u).rgb;
	float q=ca*r*r*4.; c.r=mix(c.r,texture(screen,u+d*q).r,.7); c.b=mix(c.b,texture(screen,u-d*q).b,.7);
	c*=1.-vig*smoothstep(.45,1.15,r); c+=(fract(sin(dot(FRAGCOORD.xy+fract(TIME)*91.,vec2(12.9898,78.233)))*43758.5453)-.5)*grain; COLOR=vec4(c*(1.-fade),1.); }

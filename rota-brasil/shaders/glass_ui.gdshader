shader_type canvas_item;
// Vidro fosco do HUD: desfoca o jogo atras do painel
uniform sampler2D scr : hint_screen_texture, repeat_disable, filter_linear_mipmap; uniform vec2 sz=vec2(100.); uniform float rad=16.; uniform float ring=0.; uniform float blur=3.6; uniform float dark=.5;
float sd(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
void fragment(){
	vec2 p=(UV-.5)*sz; float d=sd(p,sz*.5-1.,min(rad,min(sz.x,sz.y)*.5-1.)); if(ring>0.) d=max(d,ring-length(p));
	vec2 o=SCREEN_PIXEL_SIZE*exp2(blur)*.75; vec3 c=textureLod(scr,SCREEN_UV,blur).rgb*.28; c+=(textureLod(scr,SCREEN_UV+o*vec2(1.,.4),blur).rgb+textureLod(scr,SCREEN_UV+o*vec2(-.4,1.),blur).rgb+textureLod(scr,SCREEN_UV+o*vec2(-1.,-.4),blur).rgb+textureLod(scr,SCREEN_UV+o*vec2(.4,-1.),blur).rgb)*.18;
	float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,.7)*(1.-dark)+vec3(.018,.022,.026); c+=smoothstep(2.4,0.,abs(d+1.2))*mix(.16,.05,UV.y); COLOR=vec4(c,smoothstep(.7,-.7,d)*COLOR.a);
}

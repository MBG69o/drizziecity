shader_type canvas_item;
// Versao leve do painel do HUD, sem desfoque
uniform vec2 sz=vec2(100.); uniform float rad=16.; uniform float ring=0.; uniform float blur=3.6; uniform float dark=.5;
float sd(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
void fragment(){ vec2 p=(UV-.5)*sz; float d=sd(p,sz*.5-1.,min(rad,min(sz.x,sz.y)*.5-1.)); if(ring>0.) d=max(d,ring-length(p)); COLOR=vec4(vec3(.05,.06,.065)+smoothstep(2.4,0.,abs(d+1.2))*.14,smoothstep(.7,-.7,d)*COLOR.a*(dark+.02)); }

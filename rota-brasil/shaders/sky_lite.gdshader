shader_type sky;
// ceu leve do motor Compativel: um HDRI por vez, com o mesmo tratamento de cor do ceu completo
uniform sampler2D pano : filter_linear, repeat_enable; uniform sampler2D dia : filter_linear, repeat_enable; uniform float quente=0.; uniform float night=0.; uniform float rot=0.; uniform vec3 haze=vec3(.6,.7,.8);
void sky(){
	vec2 uv=vec2(atan(EYEDIR.x,-EYEDIR.z)/6.28318+.5+rot,acos(clamp(EYEDIR.y,-1.,1.))/3.14159); vec3 c=textureLod(pano,uv,0.).rgb;
	if(quente>.01){ c.g=min(c.g,mix(c.g,(c.r+c.b)*.5,.9)); c=mix(textureLod(dia,uv,0.).rgb*vec3(.95,.80,.85),c*vec3(1.05,.95,1.16),.55); }
	float l=dot(c,vec3(.3,.5,.2)); c=mix(c,vec3(.008,.014,.035)+l*vec3(.012,.016,.028),night); COLOR=mix(c,haze,smoothstep(.10,-.02,EYEDIR.y)*.85);
}

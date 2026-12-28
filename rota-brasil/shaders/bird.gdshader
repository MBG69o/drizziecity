shader_type spatial;
render_mode cull_disabled;
varying float s; void vertex(){ float ph=INSTANCE_CUSTOM.x*6.283; float f=sin(TIME*(6.+INSTANCE_CUSTOM.y*3.)+ph)*smoothstep(-.4,.3,sin(TIME*.5+ph)); VERTEX.y+=abs(VERTEX.x)*f*.75; float a=TIME*.12*(1.+INSTANCE_CUSTOM.y)+ph; float R=18.+30.*INSTANCE_CUSTOM.z; mat3 m=mat3(vec3(cos(a),0.,-sin(a)),vec3(0.,1.,0.),vec3(sin(a),0.,cos(a))); VERTEX=m*(VERTEX+vec3(R,0.,0.))+vec3(0.,sin(TIME*.3+ph)*4.,0.); s=INSTANCE_CUSTOM.w; }
void fragment(){ ALBEDO=mix(vec3(.03),vec3(.9),step(.5,s)); ROUGHNESS=.8; }

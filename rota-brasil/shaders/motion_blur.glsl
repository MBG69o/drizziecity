#[compute]
#version 450
layout(local_size_x=8,local_size_y=8,local_size_z=1) in;
layout(rgba16f,set=0,binding=0) uniform image2D img;
layout(set=0,binding=1) uniform sampler2D vel;
layout(set=0,binding=2) uniform sampler2D src;
layout(push_constant,std430) uniform P{ vec2 size; float strength; float copy; } p;
void main(){
	ivec2 q=ivec2(gl_GlobalInvocationID.xy); if(any(greaterThanEqual(q,ivec2(p.size)))) return; vec2 uv=(vec2(q)+.5)/p.size;
	vec2 v=texture(vel,uv).xy*p.strength; float l=length(v*p.size); if(p.copy>.5||l<1.2){ imageStore(img,q,texelFetch(src,q,0)); return; } float mx=32.; if(l>mx) v*=mx/l;
	float j=fract(52.9829189*fract(dot(vec2(q),vec2(.06711056,.00583715))))-.5; vec4 c=vec4(0.); float w=0.;
	for(int i=0;i<9;i++){ float t=(float(i)+j)/8.-.5; vec2 u=uv+v*t; vec2 vv=texture(vel,u).xy*p.strength; float k=i==4?1.:clamp(length(vv*p.size)/max(l,1.)*1.5,.0,1.); c+=texture(src,u)*k; w+=k; }
	imageStore(img,q,c/max(w,.001));
}

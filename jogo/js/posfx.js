// Acabamento da imagem: suavização, oclusão de ambiente, brilho do que emite luz, luz volumétrica, tons de filme, correção de cor e nitidez.
'use strict';
const Pos = {
  on: true, k: 1, ao: true, br: true, le: false, vo: false, am: 4, na: 12, al: null, w: 0, h: 0,
  iniciar() {
    const vs = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', mk = (f, un) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: 'varying vec2 u;\n' + f, uniforms: un, depthTest: false, depthWrite: false, toneMapped: false });
    this.cn = new THREE.Scene(); this.cm = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.cn.add(this.q); const t = v => ({ value: v === undefined ? null : v });
    this.mAO = mk(`uniform sampler2D d;uniform mat4 ip,p;uniform vec2 px;vec3 P(vec2 c){c=(floor(c/px)+.5)*px;vec4 v=ip*vec4(vec3(c,texture2D(d,c).r)*2.-1.,1.);return v.xyz/v.w;}
      void main(){vec2 u=(floor(u/px-.5+.01)+.5)*px;vec3 o=P(u);if(-o.z>220.){gl_FragColor=vec4(1.,-o.z,0.,1.);return;}vec3 r=P(u+vec2(px.x,0.)),l=P(u-vec2(px.x,0.)),c=P(u+vec2(0.,px.y)),b=P(u-vec2(0.,px.y));vec3 dx=abs(r.z-o.z)<abs(o.z-l.z)?r-o:o-l,dy=abs(c.z-o.z)<abs(o.z-b.z)?c-o:o-b;vec3 n=normalize(cross(dx,dy));
      float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832,s=0.,R=.9+min(-o.z,60.)*.018;float rs=R*p[1][1]*.5/-o.z;rs=min(rs,.22);
      for(int i=0;i<NA;i++){float f=(float(i)+.5)/float(NA),g=a+float(i)*2.4;vec2 q=u+vec2(cos(g)*p[0][0]/p[1][1],sin(g))*rs*sqrt(f);vec3 v=P(q)-o;float L=dot(v,v);s+=max(0.,dot(v,n)-.02-.002*-o.z)/(L+.02)*step(L,R*R*2.2);}
      float ao=clamp(1.-s*2.4/float(NA)*R,0.,1.);gl_FragColor=vec4(mix(ao,1.,smoothstep(90.,220.,-o.z)),-o.z,0.,1.);}`, { d: t(), ip: t(new THREE.Matrix4()), p: t(new THREE.Matrix4()), px: t(new THREE.Vector2()) });
    this.mBl = mk('uniform sampler2D t;uniform vec2 px;void main(){vec2 c=texture2D(t,u).rg;float s=0.,w=0.;for(int i=-2;i<2;i++)for(int j=-2;j<2;j++){vec2 v=texture2D(t,u+(vec2(float(i),float(j))+.5)*px).rg;float k=max(.001,1.-abs(v.g-c.g)/(.25+c.g*.03));s+=v.r*k;w+=k;}gl_FragColor=vec4(s/w,c.g,0.,1.);}', { t: t(), px: t(new THREE.Vector2()) });
    this.mDn = mk(`uniform sampler2D t;uniform vec2 px;uniform float lim;
#ifdef EMI
vec3 E(vec2 p){vec4 v=texture2D(t,p);vec3 c=min(v.rgb,vec3(12.));float l=max(c.r,max(c.g,c.b));return c*(clamp(v.a-1.,0.,1.)+max(0.,l-3.2)/max(l,.001)*.35)/(1.+l*.06);}
void main(){gl_FragColor=vec4(E(u)*.5+(E(u+px)+E(u-px)+E(u+vec2(px.x,-px.y))+E(u+vec2(-px.x,px.y)))*.125,1.);}
#else
void main(){vec3 c=texture2D(t,u).rgb*.5+(texture2D(t,u+px).rgb+texture2D(t,u-px).rgb+texture2D(t,u+vec2(px.x,-px.y)).rgb+texture2D(t,u+vec2(-px.x,px.y)).rgb)*.125;gl_FragColor=vec4(c,1.);}
#endif`, { t: t(), px: t(new THREE.Vector2()), lim: t(0) }); this.mEm = this.mDn.clone(); this.mEm.defines = { EMI: 1 };
    this.mUp = mk('uniform sampler2D t,b;uniform vec2 px;void main(){vec3 c=texture2D(t,u).rgb*.25;for(int i=0;i<4;i++){float a=float(i)*1.5708;vec2 o=vec2(cos(a),sin(a));c+=texture2D(t,u+o*px).rgb*.125+texture2D(t,u+(o+vec2(-o.y,o.x))*px).rgb*.0625;}gl_FragColor=vec4(c*.62+texture2D(b,u).rgb*.55,1.);}', { t: t(), b: t(), px: t(new THREE.Vector2()) });
    this.mLe = mk(`uniform sampler2D t,d;uniform mat4 mv;uniform vec2 px,nf;uniform vec3 dof;uniform float obt,zj;${LENTE_GLSL}
      void main(){vec4 c=texture2D(t,u);float p=texture2D(d,u).r,z=Zl(p);vec2 v=vec2(0.);if(obt>0.){vec4 q=mv*vec4(vec3(u,p)*2.-1.,1.);v=(u-q.xy/q.w*.5-.5)*obt*smoothstep(zj*.85,zj*1.25,z);v*=min(1.,.035/max(length(v),1e-5));}
      float k=coc(z),r=k*.013;if(r<px.y*.6&&length(v/px)<.7){gl_FragColor=c;return;}
      float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),w=1.;vec4 s=vec4(min(c.rgb,vec3(24.)),c.a);vec2 as=vec2(px.x/px.y,1.);
      for(int i=0;i<NT;i++){float f=(float(i)+a)/float(NT),g=(float(i)+a)*2.4;vec2 q=u+vec2(cos(g),sin(g))*sqrt(f)*r*as+v*(fract(f*3.1+a)-.5);float y=Zl(texture2D(d,q).r),e=max(step(z*.88,y),step(k*.7,coc(y))*step(.02,k));vec4 m=texture2D(t,q);s+=vec4(min(m.rgb,vec3(24.)),m.a)*e;w+=e;}
      s/=w;gl_FragColor=vec4(s.rgb,mix(s.a,min(s.a,1.)*.4+max(s.a-1.,0.),clamp(k*1.5,0.,1.)));}`, { t: t(), d: t(), mv: t(new THREE.Matrix4()), px: t(new THREE.Vector2()), nf: t(new THREE.Vector2()), dof: t(new THREE.Vector3()), obt: t(0), zj: t(5) }); this.mLe.defines = { NT: cel0 ? 7 : 16 };
    this.mFim = mk(`uniform sampler2D t,ao,b;uniform vec2 px;uniform float ex,noite,nit,up,filme,seg;
vec4 amplia(vec2 q){vec2 p=q/px,a=floor(p-.5)+.5,f=p-a,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,o=(a+w2/w)*px,m=(a-1.)*px,n=(a+2.)*px;vec4 A=texture2D(t,vec2(o.x,m.y)),B=texture2D(t,vec2(m.x,o.y)),C=texture2D(t,o),D=texture2D(t,vec2(n.x,o.y)),E=texture2D(t,vec2(o.x,n.y));float a1=w.x*w0.y,b1=w0.x*w.y,c1=w.x*w.y,d1=w3.x*w.y,e1=w.x*w3.y;return clamp((A*a1+B*b1+C*c1+D*d1+E*e1)/(a1+b1+c1+d1+e1),min(min(A,B),min(C,min(D,E))),max(max(A,B),max(C,max(D,E))));}
#ifdef VO
uniform sampler2D vo;
#endif
uniform mediump sampler3D lut;float lz(vec3 c){float l=dot(c,vec3(.25,.65,.10))*ex*2.2;return l/(l+.8);}
      vec3 tom(vec3 v){v*=ex*1.55;const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);v=A*v;v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081);return clamp(B*v,0.,1.);}
      void main(){vec4 c4=up>.5?amplia(u):texture2D(t,u);vec3 c=c4.rgb;float m=lz(c);
if(filme>0.){vec2 e=u-.5;float r2=dot(e,e);if(r2>.06){e*=(r2-.06)*.0085;vec3 o=texture2D(t,u).rgb;c.r=max(0.,c.r+texture2D(t,u-e).r-o.r);c.b=max(0.,c.b+texture2D(t,u+e).b-o.b);}}
#ifdef AO
{float a=mix(1.,texture2D(ao,u).r,.85*min(c4.a,1.));vec3 e=min(c*ex,vec3(.8));c*=max(vec3(a),((e*2.04-.33)*a-(e*4.8-.64))*a*a+(e*2.76+.69)*a);}
#endif
#ifdef VO
{vec4 v=texture2D(vo,u);c=c*v.a+v.rgb;}
#endif
#ifdef BR
{vec3 g=texture2D(b,u).rgb;c+=g*(.22+.16*noite);if(filme>0.)c+=g*vec3(.05,.014,.004);}
#endif
c=tom(c);float v=(lz(texture2D(t,u+vec2(px.x,0.)).rgb)+lz(texture2D(t,u-vec2(px.x,0.)).rgb)+lz(texture2D(t,u+vec2(0.,px.y)).rgb)+lz(texture2D(t,u-vec2(0.,px.y)).rgb))*.25;c+=clamp((m-v)*nit,-.06,.06);
      vec2 q=u-.5;c*=1.-dot(q,q)*.34;c=max(c,0.);c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));c=texture(lut,clamp(c,0.,1.)*(23./24.)+.5/24.).rgb;c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;if(filme>0.){vec3 q3=fract(vec3(floor(gl_FragCoord.xy/1.3).xyx+seg)*.1031);q3+=dot(q3,q3.yzx+33.33);float l=dot(c,vec3(.3,.6,.1));c+=(fract((q3.x+q3.y)*q3.z)-.5)*.030*(1.-l*.75);}gl_FragColor=vec4(c,1.);}`, { t: t(), ao: t(), b: t(), px: t(new THREE.Vector2()), ex: t(1), noite: t(0), nit: t(.4), up: t(0), filme: t(0), seg: t(0), vo: t(), lut: t() });
    // luz do sol espalhada no ar (com as sombras de casas e árvores), cones dos postes e do farol
    this.mVo = mk(`#include <packing>
uniform sampler2D d,sm;uniform mat4 iv,ms;uniform vec3 eu,sd,sc,fp,fd,amb;uniform vec4 lp[8];uniform float den,dl,ff,y0,rs;
#ifdef NV
uniform sampler2D tR;uniform float tv;
#endif
      void main(){vec4 q=iv*vec4(vec3(u,texture2D(d,u).r)*2.-1.,1.);vec3 r=q.xyz/q.w-eu;float D=length(r);r/=D;float M=min(D,115.),j=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
      float T=1.,k=M/float(NP),mu=dot(r,sd),ph=.16+.30/pow(1.36-1.2*mu,1.5);vec3 L=vec3(0.);
      for(int i=0;i<NP;i++){float a=(float(i)+j)/float(NP),t=M*a*a,dt=max(2.*M*a/float(NP),.02);vec3 p=eu+r*t;float dn=den*exp(-max(p.y-y0,0.)*.045);
#ifdef NV
dn*=.45+1.1*textureLod(tR,(p.xz+p.y*vec2(.7,.4)+vec2(tv,tv*.4))/170.,0.).r;
#endif
vec4 s=ms*vec4(p,1.);vec3 c=s.xyz/s.w;float l=1.;if(rs>0.&&c.x>0.&&c.x<1.&&c.y>0.&&c.y<1.&&c.z<1.)l=step(c.z-.0012,unpackRGBAToDepth(texture2D(sm,c.xy)));
      vec3 e=sc*ph*l+amb;L+=T*dn*dt*e;if(ff>0.){vec3 v=p-fp;float o=length(v)+.01;L+=vec3(1.,.93,.8)*ff*dl*dt*smoothstep(.86,.985,dot(v/o,fd))/(1.+o*o*.03)*step(o,60.);}T*=exp(-dn*dt);}
      for(int i=0;i<NL;i++){vec3 o=lp[i].xyz-eu;if(lp[i].w<=0.)continue;float b=dot(o,r),h=sqrt(max(dot(o,o)-b*b,.0))+.35,t0=clamp(b+h*.5,0.,D);float I=(atan((D-b)/h)-atan(-b/h))/h;vec3 v=normalize(r*t0-o+vec3(0.,-.05,0.));L+=vec3(1.,.66,.32)*lp[i].w*dl*I*(.12+.88*smoothstep(.25,.95,-v.y));}
      gl_FragColor=vec4(L,T);}`, { d: t(), sm: t(), iv: t(new THREE.Matrix4()), ms: t(new THREE.Matrix4()), eu: t(new THREE.Vector3()), sd: t(new THREE.Vector3()), sc: t(new THREE.Vector3()), fp: t(new THREE.Vector3()), fd: t(new THREE.Vector3()), amb: t(new THREE.Vector3()), lp: t(Array.from({ length: 8 }, () => new THREE.Vector4())), den: t(0), dl: t(0), ff: t(0), y0: t(0), rs: t(0), tR: t(ruidoTex()), tv: t(0) });
    this.mVb = mk('uniform sampler2D t,d;uniform vec2 px,nf;float Z(vec2 p){return nf.x*nf.y/(nf.y-texture2D(d,p).r*(nf.y-nf.x));}void main(){float c=Z(u),w=0.;vec4 s=vec4(0.);for(int i=-2;i<2;i++)for(int j=-2;j<2;j++){vec2 p=u+(vec2(float(i),float(j))+.5)*px;float k=max(.002,1.-abs(Z(p)-c)/(.4+c*.08));s+=texture2D(t,p)*k;w+=k;}gl_FragColor=s/w;}', { t: t(), d: t(), px: t(new THREE.Vector2()), nf: t(new THREE.Vector2()) });
  },
  tamanho(w, h) {
    const c = w + ' ' + h + ' ' + this.am + this.fx + this.ao + this.br + this.na + this.vo + this.le; if (this.c === c) return; this.c = c; if (this.al) { this.al.depthTexture && this.al.depthTexture.dispose(); for (const a of [this.al, this.a1, this.a2, this.v1, this.v2, this.fo, ...this.B, ...this.U]) if (a) a.dispose(); } const H = THREE.HalfFloatType, o = { type: H, depthBuffer: false, generateMipmaps: false }, m = (x, y) => new THREE.WebGLRenderTarget(Math.max(2, x | 0), Math.max(2, y | 0), o);
    this.al = new THREE.WebGLRenderTarget(w, h, { type: H, samples: this.am, depthTexture: this.ao || this.vo ? new THREE.DepthTexture(w, h, THREE.UnsignedIntType) : null, generateMipmaps: false }); this.fo = this.le ? m(w, h) : null; { const f = this.fx ? 3 : 2; this.a1 = this.ao ? m(w / f, h / f) : null; this.a2 = this.ao ? m(w / f, h / f) : null; } { const f = (cel0 ? 3 : 2) + (this.fx ? 1 : 0); this.v1 = this.vo ? m(w / f, h / f) : null; this.v2 = this.vo ? m(w / f, h / f) : null; this.mVo.defines = { NP: this.fx ? 7 : cel0 ? 9 : Mundo.q > 1 ? 18 : 13, NL: cel0 ? 4 : 8 }; if (!cel0) this.mVo.defines.NV = 1; this.mVo.needsUpdate = true; } this.B = []; this.U = []; if (this.br) for (let i = 1; i < (this.fx ? 6 : Mundo.q ? 7 : 5) && h >> i > 8; i++) { this.B.push(m(w >> i, h >> i)); this.U.push(m(w >> i, h >> i)); }
    this.mAO.defines = { NA: this.na }; this.mAO.needsUpdate = true; const d = this.mFim.defines = {}; if (this.ao) d.AO = 1; if (this.br) d.BR = 1; if (this.vo) d.VO = 1; this.mFim.needsUpdate = true;
  },
  escala(k) { this.k = k; if (this.direto || !this.on) rend.setPixelRatio(this.pr * k); }, // no modo Leve a própria tela encolhe
  soltar() { if (!this.al) return; this.c = ''; this.al.depthTexture && this.al.depthTexture.dispose(); for (const a of [this.al, this.a1, this.a2, this.v1, this.v2, this.fo, ...this.B, ...this.U]) if (a) a.dispose(); this.al = null; },
  altura() { return rend.domElement.height * (this.direto || !this.on ? 1 : this.k); },
  preparar() { if (!this.cn) this.iniciar(); const s = rend.getDrawingBufferSize(this.v || (this.v = new THREE.Vector2())); this.tamanho(Math.max(2, Math.round(s.x * this.k)), Math.max(2, Math.round(s.y * this.k))); },
  passa(m, alvo) { this.q.material = m; rend.setRenderTarget(alvo); rend.render(this.cn, this.cm); },
  desenhar(cena, cam) {
    if (!this.on || this.direto) { Agua.u.refr.value = 0; cam.layers.enable(1); rend.setRenderTarget(null); rend.render(cena, cam); return; } this.preparar(); const w = this.al.width, h = this.al.height; const esp = Espelho.desenhar(cena, w, h); if (esp) cena.matrixWorldAutoUpdate = false; const agua = Agua.antes(w, h); rend.setRenderTarget(this.al); rend.render(cena, cam); if (agua) Agua.depois(cena); cena.matrixWorldAutoUpdate = true; let u; if (this.vo) this.volume(cam, w, h);
    if (this.ao) { u = this.mAO.uniforms; u.d.value = this.al.depthTexture; u.ip.value.copy(cam.projectionMatrixInverse); u.p.value.copy(cam.projectionMatrix); u.px.value.set(1 / w, 1 / h); this.passa(this.mAO, this.a1); u = this.mBl.uniforms; u.t.value = this.a1.texture; u.px.value.set(1 / this.a1.width, 1 / this.a1.height); this.passa(this.mBl, this.a2); }
    let ant = this.al; if (this.br) {
      this.B.forEach((b, i) => { u = (i ? this.mDn : this.mEm).uniforms; u.t.value = ant.texture; u.px.value.set(1 / ant.width, 1 / ant.height); this.passa(i ? this.mDn : this.mEm, b); ant = b; });
      u = this.mUp.uniforms; for (let i = this.B.length - 2; i >= 0; i--) { u.t.value = ant.texture; u.b.value = this.B[i].texture; u.px.value.set(1 / ant.width, 1 / ant.height); this.passa(this.mUp, this.U[i]); ant = this.U[i]; }
    }
    let img = this.al; if (this.le && Lente.preparar(this.mLe.uniforms)) { u = this.mLe.uniforms; u.t.value = this.al.texture; u.d.value = this.al.depthTexture; u.px.value.set(1 / w, 1 / h); this.passa(this.mLe, this.fo); img = this.fo; }
    u = this.mFim.uniforms; u.t.value = img.texture; u.filme.value = Fx.filme ? 1 : 0; u.seg.value = Math.floor(performance.now() / 42) % 97; u.ao.value = this.ao ? this.a2.texture : null; u.b.value = this.br ? ant.texture : null; u.px.value.set(1 / w, 1 / h); u.ex.value = rend.toneMappingExposure; u.noite.value = Mundo.noite; u.vo.value = this.vo ? this.v2.texture : null; u.lut.value = LUT.att(); u.nit.value = (this.k < .95 ? .7 : .42) * (Mundo.sol.shadow.radius > 2 ? .55 : 1); u.up.value = this.k < .97 ? 1 : 0; this.passa(this.mFim, null);
  },
  volume(cam, w, h) {
    const u = this.mVo.uniforms, M = Mundo, n = M.noite, s = M.sol, d = _v.copy(s.position).sub(s.target.position).normalize(), sy = Math.abs(Math.sin((M.hora - 6) / 12 * PI)), po = smooth(.55, .05, sy); u.d.value = this.al.depthTexture; u.iv.value.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse); u.ms.value.copy(s.shadow.matrix); const mp = s.castShadow && s.shadow.map; u.sm.value = mp ? mp.texture : null; u.rs.value = mp ? 1 : 0; u.tv.value = J.t * .9; u.eu.value.copy(cam.position); u.sd.value.copy(d);
    u.sc.value.set(s.color.r, s.color.g, s.color.b).multiplyScalar(s.intensity * .42); u.amb.value.set(cena.fog.color.r, cena.fog.color.g, cena.fog.color.b).multiplyScalar(.12 + .5 * M.poeira); u.den.value = .0009 + .0026 * po * (1 - n) + .0025 * M.chuva + .012 * M.poeira + .0012 * Mat.u.molh.value; u.y0.value = H(cam.position.x, cam.position.z);
    const lz = Mat.u.luzN.value / 1.6; u.dl.value = .035 * (1 + M.chuva * 1.2 + M.poeira * 2); u.ff.value = farol.visible ? farol.intensity / 42 : 0; if (u.ff.value) { u.fp.value.copy(farol.position); u.fd.value.copy(farol.target.position).sub(farol.position).normalize(); } u.lp.value.forEach((q, i) => { const c = M.lampV && M.lampV[i]; c && lz > 0 ? q.set(c[1], c[2] - .1, c[3], lz) : q.set(0, 0, 0, 0); });
    this.passa(this.mVo, this.v1); const b = this.mVb.uniforms; b.t.value = this.v1.texture; b.d.value = this.al.depthTexture; b.px.value.set(1 / this.v1.width, 1 / this.v1.height); b.nf.value.set(cam.near, cam.far); this.passa(this.mVb, this.v2);
  }
};

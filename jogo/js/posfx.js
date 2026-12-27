// Acabamento da imagem: suavização, oclusão de ambiente, brilho, tons de filme e nitidez.
'use strict';
const Pos = {
  on: true, k: 1, ao: true, br: true, am: 4, na: 12, al: null, w: 0, h: 0,
  iniciar() {
    const vs = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', mk = (f, un) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: 'varying vec2 u;\n' + f, uniforms: un, depthTest: false, depthWrite: false, toneMapped: false });
    this.cn = new THREE.Scene(); this.cm = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.cn.add(this.q); const t = v => ({ value: v === undefined ? null : v });
    this.mAO = mk(`uniform sampler2D d;uniform mat4 ip,p;uniform vec2 px;vec3 P(vec2 c){c=(floor(c/px)+.5)*px;vec4 v=ip*vec4(vec3(c,texture2D(d,c).r)*2.-1.,1.);return v.xyz/v.w;}
      void main(){vec2 u=(floor(u/px-.5+.01)+.5)*px;vec3 o=P(u);if(-o.z>220.){gl_FragColor=vec4(1.,-o.z,0.,1.);return;}vec3 r=P(u+vec2(px.x,0.)),l=P(u-vec2(px.x,0.)),c=P(u+vec2(0.,px.y)),b=P(u-vec2(0.,px.y));vec3 dx=abs(r.z-o.z)<abs(o.z-l.z)?r-o:o-l,dy=abs(c.z-o.z)<abs(o.z-b.z)?c-o:o-b;vec3 n=normalize(cross(dx,dy));
      float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832,s=0.,R=.9+min(-o.z,60.)*.018;float rs=R*p[1][1]*.5/-o.z;rs=min(rs,.22);
      for(int i=0;i<NA;i++){float f=(float(i)+.5)/float(NA),g=a+float(i)*2.4;vec2 q=u+vec2(cos(g)*p[0][0]/p[1][1],sin(g))*rs*sqrt(f);vec3 v=P(q)-o;float L=dot(v,v);s+=max(0.,dot(v,n)-.02-.002*-o.z)/(L+.02)*step(L,R*R*2.2);}
      float ao=clamp(1.-s*2.4/float(NA)*R,0.,1.);gl_FragColor=vec4(mix(ao,1.,smoothstep(90.,220.,-o.z)),-o.z,0.,1.);}`, { d: t(), ip: t(new THREE.Matrix4()), p: t(new THREE.Matrix4()), px: t(new THREE.Vector2()) });
    this.mBl = mk('uniform sampler2D t;uniform vec2 px;void main(){vec2 c=texture2D(t,u).rg;float s=0.,w=0.;for(int i=-2;i<2;i++)for(int j=-2;j<2;j++){vec2 v=texture2D(t,u+(vec2(float(i),float(j))+.5)*px).rg;float k=max(.001,1.-abs(v.g-c.g)/(.25+c.g*.03));s+=v.r*k;w+=k;}gl_FragColor=vec4(s/w,c.g,0.,1.);}', { t: t(), px: t(new THREE.Vector2()) });
    this.mDn = mk('uniform sampler2D t;uniform vec2 px;uniform float lim;void main(){vec3 c=texture2D(t,u).rgb*.5+(texture2D(t,u+px).rgb+texture2D(t,u-px).rgb+texture2D(t,u+vec2(px.x,-px.y)).rgb+texture2D(t,u+vec2(-px.x,px.y)).rgb)*.125;if(lim>0.){c=min(c,vec3(12.));float l=max(c.r,max(c.g,c.b));c*=max(0.,l-lim)/max(l,.001);}gl_FragColor=vec4(c,1.);}', { t: t(), px: t(new THREE.Vector2()), lim: t(0) });
    this.mUp = mk('uniform sampler2D t,b;uniform vec2 px;void main(){vec3 c=texture2D(t,u).rgb*.25;for(int i=0;i<4;i++){float a=float(i)*1.5708;vec2 o=vec2(cos(a),sin(a));c+=texture2D(t,u+o*px).rgb*.125+texture2D(t,u+(o+vec2(-o.y,o.x))*px).rgb*.0625;}gl_FragColor=vec4(c*.62+texture2D(b,u).rgb*.55,1.);}', { t: t(), b: t(), px: t(new THREE.Vector2()) });
    this.mFim = mk(`uniform sampler2D t,ao,b;uniform vec2 px;uniform float ex,noite,nit;float lz(vec3 c){float l=dot(c,vec3(.25,.65,.10))*ex*2.2;return l/(l+.8);}
      vec3 tom(vec3 v){v*=ex*1.55;const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);v=A*v;v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081);return clamp(B*v,0.,1.);}
      void main(){vec3 c=texture2D(t,u).rgb;float m=lz(c);
#ifdef AO
c*=mix(1.,texture2D(ao,u).r,.85);
#endif
#ifdef BR
c+=texture2D(b,u).rgb*(.10+.10*noite);
#endif
c=tom(c);float v=(lz(texture2D(t,u+vec2(px.x,0.)).rgb)+lz(texture2D(t,u-vec2(px.x,0.)).rgb)+lz(texture2D(t,u+vec2(0.,px.y)).rgb)+lz(texture2D(t,u-vec2(0.,px.y)).rgb))*.25;c+=clamp((m-v)*nit,-.06,.06);
      float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.10);c=mix(c,c*c*(3.-2.*c),.16);c*=mix(vec3(1.01,1.,.985),vec3(1.03,1.,.965),smoothstep(0.,.6,l));vec2 q=u-.5;c*=1.-dot(q,q)*.34;c=max(c,0.);c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;gl_FragColor=vec4(c,1.);}`, { t: t(), ao: t(), b: t(), px: t(new THREE.Vector2()), ex: t(1), noite: t(0), nit: t(.4) });
  },
  tamanho(w, h) {
    const c = w + ' ' + h + ' ' + this.am + this.ao + this.br + this.na; if (this.c === c) return; this.c = c; if (this.al) { this.al.depthTexture && this.al.depthTexture.dispose(); for (const a of [this.al, this.a1, this.a2, ...this.B, ...this.U]) if (a) a.dispose(); } const H = THREE.HalfFloatType, o = { type: H, depthBuffer: false, generateMipmaps: false }, m = (x, y) => new THREE.WebGLRenderTarget(Math.max(2, x | 0), Math.max(2, y | 0), o);
    this.al = new THREE.WebGLRenderTarget(w, h, { type: H, samples: this.am, depthTexture: this.ao ? new THREE.DepthTexture(w, h, THREE.UnsignedIntType) : null, generateMipmaps: false }); this.a1 = this.ao ? m(w / 2, h / 2) : null; this.a2 = this.ao ? m(w / 2, h / 2) : null; this.B = []; this.U = []; if (this.br) for (let i = 1; i < 7 && h >> i > 8; i++) { this.B.push(m(w >> i, h >> i)); this.U.push(m(w >> i, h >> i)); }
    this.mAO.defines = { NA: this.na }; this.mAO.needsUpdate = true; const d = this.mFim.defines = {}; if (this.ao) d.AO = 1; if (this.br) d.BR = 1; this.mFim.needsUpdate = true;
  },
  preparar() { if (!this.cn) this.iniciar(); const s = rend.getDrawingBufferSize(this.v || (this.v = new THREE.Vector2())); this.tamanho(Math.max(2, Math.round(s.x * this.k)), Math.max(2, Math.round(s.y * this.k))); },
  passa(m, alvo) { this.q.material = m; rend.setRenderTarget(alvo); rend.render(this.cn, this.cm); },
  desenhar(cena, cam) {
    if (!this.on) { rend.setRenderTarget(null); rend.render(cena, cam); return; } this.preparar(); const w = this.al.width, h = this.al.height; rend.setRenderTarget(this.al); rend.render(cena, cam); let u;
    if (this.ao) { u = this.mAO.uniforms; u.d.value = this.al.depthTexture; u.ip.value.copy(cam.projectionMatrixInverse); u.p.value.copy(cam.projectionMatrix); u.px.value.set(1 / w, 1 / h); this.passa(this.mAO, this.a1); u = this.mBl.uniforms; u.t.value = this.a1.texture; u.px.value.set(1 / this.a1.width, 1 / this.a1.height); this.passa(this.mBl, this.a2); }
    let ant = this.al; if (this.br) {
      u = this.mDn.uniforms; this.B.forEach((b, i) => { u.t.value = ant.texture; u.px.value.set(1 / ant.width, 1 / ant.height); u.lim.value = i ? 0 : 1.15; this.passa(this.mDn, b); ant = b; });
      u = this.mUp.uniforms; for (let i = this.B.length - 2; i >= 0; i--) { u.t.value = ant.texture; u.b.value = this.B[i].texture; u.px.value.set(1 / ant.width, 1 / ant.height); this.passa(this.mUp, this.U[i]); ant = this.U[i]; }
    }
    u = this.mFim.uniforms; u.t.value = this.al.texture; u.ao.value = this.ao ? this.a2.texture : null; u.b.value = this.br ? ant.texture : null; u.px.value.set(1 / w, 1 / h); u.ex.value = rend.toneMappingExposure; u.noite.value = Mundo.noite; u.nit.value = this.k < .95 ? .6 : .42; this.passa(this.mFim, null);
  }
};

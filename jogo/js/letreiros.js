// Letreiros luminosos: painel de LED com texto que rola, néon, cruz de farmácia, cilindro de barbearia e cordão de lâmpadas. Desenho feito por conta no shader e repetido por instância.
'use strict';
const Letreiros = {
  on: true, L: null, x: 1e9, z: 0, min: -1, MAX: 64, LIN: 40, LARG: 1024,
  // textos de uso geral: nada aqui afirma algo sobre um comércio de verdade
  TXT: ['', 'SEJA BEM-VINDO  •  ACEITAMOS PIX E CARTÃO  •  VOLTE SEMPRE', 'BEM-VINDO A CANAPI  •  ALAGOAS  •  DIRIJA COM CUIDADO', 'OBRIGADO PELA PREFERÊNCIA  •  BOM DIA, SERTÃO!', 'ABERTO', 'BAR', 'PÃO QUENTE', 'HOTEL', 'LANCHES'],
  COR: { bar: 0xff3a5c, comida: 0xff8a1e, hotel: 0x34c8ff, loja: 0xff2a1a, roupa: 0xff4ac0, posto: 0xffb01e, mercado: 0x3aff6a, academia: 0x8aff2a, farmacia: 0x18ff6e, barbearia: 0xffffff },
  atlas() { // uma linha por texto; vermelho = miolo da letra, verde = tubo de néon
    const c = this.cv = document.createElement('canvas'); c.width = this.LARG; c.height = 512; this.k = c.getContext('2d', { willReadFrequently: true }); this.fim = this.TXT.map((t, i) => this.linha(i, t)); const t = this.tx = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.flipY = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  },
  linha(i, t) { const k = this.k, n = this.LIN, y = i * n; k.fillStyle = '#000'; k.fillRect(0, y, this.LARG, n); if (!t) return 1; k.textBaseline = 'middle'; k.font = '700 34px "Barlow Condensed",Impact,"Arial Narrow",sans-serif'; const e = Math.min(1, (this.LARG - 24) / k.measureText(t).width); k.save(); k.translate(8, y + n / 2 + 1); k.scale(e, 1); k.globalCompositeOperation = 'lighter'; k.fillStyle = '#f00'; k.fillText(t, 0, 0); k.strokeStyle = '#0f0'; k.lineWidth = 2.6; k.lineJoin = 'round'; k.strokeText(t, 0, 0); const w = k.measureText(t).width * e; k.restore(); return Math.min(this.LARG, w + 16); },
  relogio() { const h = Mundo.hora, m = Math.floor(h * 60) % 1440; const k = m + (Clima.a ? .5 : 0); if (k === this.min) return; this.min = k; const g = Clima.a && isFinite(Clima.a.t) ? `  •  ${Math.round(Clima.a.t)}°C` : ''; const w = this.fim[0]; this.fim[0] = this.linha(0, `${String(m / 60 | 0).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}${g}`); this.tx.needsUpdate = true; if (Math.abs(w - this.fim[0]) > 1) this.x = 1e9; },
  material(dir) {
    return new THREE.ShaderMaterial({
      fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { tT: { value: null }, tempo: { value: 0 }, noite: { value: 0 }, dia: { value: 1 }, liga: { value: 1 }, dir: { value: dir }, tR: { value: null } }]),
      vertexShader: `attribute vec4 dado;attribute vec3 tinta;attribute vec2 fimT;varying vec2 v;varying vec3 vN,vL;flat varying vec4 vD;flat varying vec3 vT;flat varying vec2 vF;
#include <fog_pars_vertex>
void main(){v=uv;vN=normal;vL=position;vD=dado;vT=tinta;vF=fimT;vec4 mvPosition=viewMatrix*instanceMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`,
      fragmentShader: `uniform sampler2D tT,tR;uniform float tempo,noite,dia,liga,dir;varying vec2 v;varying vec3 vN,vL;flat varying vec4 vD;flat varying vec3 vT;flat varying vec2 vF;
#include <fog_pars_fragment>
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float letra(vec2 px,float lin,float canal,float l){if(px.x<0.||px.x>vF.x||px.y<0.||px.y>${'40.'})return 0.;vec4 t=textureLod(tT,vec2(px.x/1024.,(lin*40.+clamp(px.y,1.5,38.5))/512.),l);return canal<.5?t.r:t.g;}
void main(){float tp=vD.x,w=vD.z,s=vD.w;vec3 cx=vec3(.05,.052,.058),em=vec3(0.),co=cx*(.25+.75*dia);bool frente=abs(vN.z)>.5;
if(tp<.5){if(frente){ // LED: cada ponto acende conforme a letra que passa por ele
  float N=16.,h=vF.y,P=h/N;vec2 m=vec2(v.x*w,(1.-v.y)*h),c=(floor(m/P)+.5)*P,f=abs(m-c)/P;float af=max(fwidth(m.x),fwidth(m.y))/P,l=log2(max(1.,af*2.5));
  float ex=40./h,L=vF.x+90.,x=c.x*ex;bool roda=vD.y>.5;x=roda?mod(x+floor((tempo*.85+s*9.)*ex/2.5)*2.5,L)-40.:x-(w*ex-vF.x)*.5;
  float a=smoothstep(.28,.6,letra(vec2(x,c.y*ex),vD.y,0.,l)),pt=mix(1.-smoothstep(.30,.46,length(f)),.55,smoothstep(.35,1.,af));float bd=step(P,min(min(m.x,w-m.x),min(m.y,h-m.y)));
  em=vT*(a*2.6+.025)*pt*bd;co=mix(co,vec3(.012),bd);}}
else if(tp<1.5){if(frente){ // néon: tubo aceso, com um piscar de mau contato de vez em quando
  float h=vF.y,ex=40./h;vec2 m=vec2(v.x*w,(1.-v.y)*h);float af=max(fwidth(m.x),fwidth(m.y))*ex,l=log2(max(1.,af));vec2 px=vec2(m.x*ex-(w*ex-vF.x)*.5,m.y*ex);float t=letra(px,vD.y,1.,l),g=letra(px,vD.y,1.,max(l,2.6));
  vec2 b=min(m,vec2(w,h)-m);float d=abs(min(b.x,b.y)-.035),aro=1.-smoothstep(.006,.012+af/ex,d),q=step(.965,h1(floor(tempo*11.)+s*91.))*step(.6,h1(floor(tempo*.35)+s*17.));float br=1.-.75*q;
  em=(vT*1.7+vec3(.55))*max(t,0.)*br*1.7+vT*g*.55*br+mix(vT.gbr,vec3(1.,.9,.6),.4)*aro*1.5;co=mix(co,vec3(.02),.8);}}
else if(tp<2.5){vec2 p=(v-.5)*2.;if(frente){ // cruz de farmácia: anéis que correm do centro para fora
  float d=min(max(abs(p.x),abs(p.y)*3.),max(abs(p.x)*3.,abs(p.y)));if(d>.97)discard;float P=.0625;vec2 c=(floor(p/P)+.5)*P;float dc=min(max(abs(c.x),abs(c.y)*3.),max(abs(c.x)*3.,abs(c.y))),r=max(abs(c.x),abs(c.y)),af=fwidth(p.x)/P,pt=mix(1.-smoothstep(.28,.45,length(p-c)/P),.6,smoothstep(.35,1.,af));
  float f=mod(tempo*.5+s,3.),o=f<1.?step(r,fract(f)*1.1):f<2.?smoothstep(.35,.0,abs(fract(r*1.6-tempo*1.1)-.5)-.12):.5+.5*sin(tempo*7.);em=vT*(.10+2.3*o)*pt*step(dc,.93);if(dc>.8&&dc<.95)em=max(em,vT*1.6*pt);co=vec3(.012);}
  else discard;}
else if(tp<3.5){if(abs(vN.y)>.5||v.y<.09||v.y>.91)co=vec3(.72,.73,.75)*(.12+.6*dia)*(.7+.3*abs(vN.x));else{ // cilindro de barbearia: a faixa sobe sem parar
  float a=fract(v.x*2.+v.y*2.2-tempo*.32),e=fwidth(v.x*2.+v.y*2.2),b=smoothstep(0.,e,a)*(1.-smoothstep(.25,.25+e,a)),r=smoothstep(.5,.5+e,a)*(1.-smoothstep(.75,.75+e,a));vec3 k=mix(mix(vec3(.95),vec3(.85,.04,.05),r),vec3(.05,.14,.75),b);float lz=pow(abs(vN.z),.6);co=k*(.10+.62*dia)*(.55+.45*lz);em=k*(.75+.35*lz)*mix(.35,1.,noite);}}
else{float o=.55+.45*sin(tempo*2.4+s*6.283);vec3 k=vT;co=k*.35*dia+.02;em=k*(.6+1.9*o);} // lâmpadas do cordão
em*=liga*(tp>2.5?mix(.35,1.,noite):mix(.75,1.15,noite));float e=max(em.r,max(em.g,em.b));vec3 c=co*(tp<2.5?1.:1.)+em;c=min(c,vec3(9.));gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
gl_FragColor.a=dir>.5?1.:1.+min(3.,e*mix(.35,1.1,noite));}`
    });
  },
  lista() { // onde fica cada letreiro: sai do ponto real do comércio, por regra e sorteio fixo
    const L = this.L = [], topo = { posto: 5.45, mercado: 5, hotel: 7.9 }, frente = { posto: 7.15 };
    const por = (t, l, X, y, Z, g, w, h, lin, cor, esc) => { const [x, z] = locW(l, X, Z); L.push({ t, x, y, z, ry: l.ry + g, w, h, lin, cor: cor === undefined ? this.COR[l.t] : cor, s: hash2(l.i + L.length * 7, 5), e: esc || [w, h, .07] }); };
    for (const l of lugares) {
      if (l.pol || !this.COR[l.t] || !l.w) continue; const R = semente(l.i * 17 + 3), lj = casas.find(q => Math.abs(q.x - l.x) < .2 && Math.abs(q.z - l.z) < .2), W = Math.min(lj ? l.w * .92 : l.w * .62, 9), alt = W < 5 ? .8 : 1.05, y0 = Math.max(H(l.x, l.z), H(...locW(l, 0, l.d / 2))) + .05, hh = topo[l.t] || 3.55, zf = frente[l.t] || l.d / 2 + (l.t === 'mercado' ? .4 : .3), y = y0 + hh; R();
      if (l.t !== 'barbearia' && R() < ({ loja: .5, roupa: .5, comida: .45, bar: .3 }[l.t] || .9)) { const w = Math.min(W * .8, 3.6), hora = l.t === 'farmacia' || l.t === 'posto' || R() < .18; const al = lj ? alturaCasa(lj) : 0; por(0, l, 0, al > 5 ? y0 + al + .30 : y + alt / 2 + .25, al > 5 ? l.d / 2 + .06 : zf, 0, hora ? 1.5 : w, .36, hora ? 0 : l.t === 'posto' ? 2 : 1 + (R() * 3 | 0)); }
      const lado = R() < .5 ? -1 : 1, X = lado * (W / 2 - .12), Z = l.d / 2 + (frente[l.t] ? 7.7 - l.d / 2 : .95), yb = y0 + (l.t === 'hotel' ? 5.4 : 3.42);
      if (l.t === 'farmacia') por(2, l, X, yb + .42, Z, PI / 2, .85, .85, 0, undefined, [.85, .85, .12]);
      if (l.t === 'bar' || l.t === 'hotel' || l.t === 'comida' && R() < .7) por(1, l, X, yb, Z, PI / 2, 1.05, .46, l.t === 'bar' ? 5 : l.t === 'hotel' ? 7 : /padaria|panific/i.test(l.n) ? 6 : R() < .5 ? 8 : 4);
      if (l.t === 'barbearia') por(3, l, l.w / 2 - .22, y0 + 1.72, l.d / 2 + .2, 0, 1, 1, 0, undefined, [.2, .92, .2]);
      if (l.t === 'bar') { const n = Math.min(14, Math.max(6, l.w / .55 | 0)), C = [0xffc060, 0xff4a3a, 0x4aff7a, 0x4a9aff, 0xffd84a]; for (let i = 0; i <= n; i++) { const u = i / n, k = (u * 2) % 1; por(4, l, (u - .5) * l.w * .94, y0 + 3.02 - Math.sin(k * PI) * .24, l.d / 2 + 1.34, 0, 1, 1, 0, C[i % C.length], [.075, .095, .075]); } }
    }
  },
  iniciar() {
    this.lista(); this.mats = [this.material(0)]; const u = this.mats[0].uniforms; u.tT.value = this.atlas(); this.u = u; this.m = [[new THREE.BoxGeometry(1, 1, 1), [0, 1, 2]], [new THREE.CylinderGeometry(.5, .5, 1, 18), [3]], [new THREE.SphereGeometry(1, 10, 7), [4]]].map(([g, T]) => { const n = T[0] === 4 ? 96 : this.MAX, m = new THREE.InstancedMesh(g, this.mats[0], n); for (const [k, q] of [['dado', 4], ['tinta', 3], ['fimT', 2]]) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * q), q); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } m.T = T; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.visible = false; m.frustumCulled = false; m.matrixWorldAutoUpdate = false; cena.add(m); return m; });
  },
  att(t) {
    if (!this.on) { if (this.m) for (const m of this.m) m.visible = false; this.x = 1e9; return; } if (!this.m) this.iniciar(); const u = this.u; u.tempo.value = t % 3600; u.noite.value = Mundo.noite; u.dia.value = 1 - Mundo.noite * .9; u.liga.value = Mundo.apagao > 0 ? 0 : 1; u.dir.value = Pos.direto || !Pos.on ? 1 : 0; this.relogio();
    const x = cam.position.x, z = cam.position.z; if (hyp(x - this.x, z - this.z) < 6) return; this.x = x; this.z = z; const A = [110, 150, 210][Mundo.q], V = this.V || (this.V = []); V.length = 0; for (const o of this.L) { const d = hyp(o.x - x, o.z - z); if (d < (o.t > 2 ? 60 : A)) { o.d = d; V.push(o); } } V.sort((a, b) => a.d - b.d);
    for (const m of this.m) { const g = m.geometry.attributes, N = m.instanceMatrix.count; let n = 0; for (const o of V) { if (!m.T.includes(o.t) || n >= N) continue; _q.setFromAxisAngle(_w.set(0, 1, 0), o.ry); m.setMatrixAt(n, _m.compose(_v.set(o.x, o.y, o.z), _q, _n.set(...o.e))); g.dado.setXYZW(n, o.t, o.lin, o.w, o.s); _c.set(o.cor); g.tinta.setXYZ(n, _c.r, _c.g, _c.b); g.fimT.setXY(n, this.fim[o.lin], o.h); n++; } m.count = n; m.visible = n > 0; if (n) { m.instanceMatrix.needsUpdate = true; for (const k of ['dado', 'tinta', 'fimT']) g[k].needsUpdate = true; } }
  }
};

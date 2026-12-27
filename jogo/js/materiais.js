// Materiais: texturas em camadas com relevo e aspereza para paredes, chão, ruas e folhagem.
'use strict';
const CAMADAS = 25, Mat = { cor: null, rel: null, med: [], u: { luzN: { value: 0 }, molh: { value: 0 }, tempo: { value: 0 }, perto: { value: new V3(0, 0, 0) } } };
// força do relevo de cada camada (0..1 de altura vira inclinação)
const FORCA = [1.5, 5, 9, 6, 6, 4, 6, 5, 4, 2, 6, 14, 3, 5, 14, 5, 4, 4, 4, 3, 6, 5, 6, 3, 1];
async function carregarTexturas(T) {
  const D = window.TEXTURAS, n = D.length, C = new Uint8Array(T * T * 4 * n), R = new Uint8Array(T * T * 4 * n), cv = document.createElement('canvas'); cv.width = T; cv.height = T * 2; const k = cv.getContext('2d', { willReadFrequently: true }); k.imageSmoothingQuality = 'high';
  const im = s => createImageBitmap(new Blob([b64(s)], { type: 'image/webp' })), all = await Promise.all(D.map(d => Promise.all([im(d[2]), im(d[3])])));
  all.forEach(([a, b], i) => {
    Mat.med[i] = new V3(...D[i][1]); k.drawImage(a, 0, 0, T, T); C.set(k.getImageData(0, 0, T, T).data, i * T * T * 4); k.drawImage(b, 0, 0, T, T * 2); const px = k.getImageData(0, 0, T, T * 2).data, o = i * T * T * 4, f = FORCA[i] * T / 1024 / 255, A = T * T * 4, m = T - 1;
    for (let y = 0; y < T; y++) { const y0 = ((y - 1) & m) * T, y1 = ((y + 1) & m) * T, l = y * T; for (let x = 0; x < T; x++) { const dx = (px[(l + ((x - 1) & m)) * 4] - px[(l + ((x + 1) & m)) * 4]) * f, dy = (px[(y1 + x) * 4] - px[(y0 + x) * 4]) * f, z = 1 / Math.sqrt(1 + dx * dx + dy * dy), q = o + (l + x) * 4; R[q] = dx * z * 127 + 128; R[q + 1] = dy * z * 127 + 128; R[q + 2] = px[A + (l + x) * 4]; R[q + 3] = px[(l + x) * 4]; } } a.close(); b.close();
  }); window.TEXTURAS = null;
  const mk = (d, s) => { const t = new THREE.DataArrayTexture(d, T, T, n); if (s) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; }; Mat.cor = mk(C, 1); Mat.rel = mk(R, 0);
}
const GLSL_BASE = `precision highp sampler2DArray;uniform sampler2DArray tM,tN;uniform vec3 med[${CAMADAS}];uniform float luzN,molh,tempo;varying vec2 vP;varying vec3 vW;
float hh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}
uniform sampler2D tR;float fb(vec2 p){return texture(tR,p/32.).r;}
vec3 relevo(vec3 N,vec2 uv,vec2 t){vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition);vec2 s=dFdx(uv),r=dFdy(uv);vec3 p=cross(b,N),q=cross(N,a);vec3 T=p*s.x+q*r.x,B=p*s.y+q*r.y;float d=max(dot(T,T),dot(B,B));float k=d==0.?0.:inversesqrt(d);return normalize(T*k*t.x+B*k*t.y+N*sqrt(max(.05,1.-dot(t,t))));}
`;
// ruído de três oitavas pronto numa textura que se repete a cada 32 unidades: uma leitura no lugar de dezenas de contas por ponto da tela
let _rt; function ruidoTex() {
  if (_rt) return _rt; const N = 512, d = new Uint8Array(N * N * 4), R = semente(77), oit = [32, 64, 128].map(p => ({ p, v: Float32Array.from({ length: p * p }, R) })), am = (o, x, y) => { const p = o.p, u = x * p / N, v = y * p / N, i = u | 0, j = v | 0; let f = u - i, g = v - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const a = (j % p) * p, b = ((j + 1) % p) * p, i1 = (i + 1) % p; return lerp(lerp(o.v[a + i], o.v[a + i1], f), lerp(o.v[b + i], o.v[b + i1], f), g); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) d.fill(Math.round((am(oit[0], x, y) * .5 + am(oit[1], x, y) * .3 + am(oit[2], x, y) * .2) * 255), (y * N + x) * 4, (y * N + x) * 4 + 4);
  _rt = new THREE.DataTexture(d, N, N); _rt.wrapS = _rt.wrapT = THREE.RepeatWrapping; _rt.minFilter = THREE.LinearMipmapLinearFilter; _rt.magFilter = THREE.LinearFilter; _rt.generateMipmaps = true; _rt.needsUpdate = true; return _rt;
}
{ // sombra com 4 leituras (usada no celular) no lugar das 17 do filtro padrão
  const k = 'shadowmap_pars_fragment', s = THREE.ShaderChunk[k], a = s.indexOf('#if defined( SHADOWMAP_TYPE_PCF )'), b = s.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )', a);
  if (a > 0 && b > a) THREE.ShaderChunk[k] = s.slice(0, a) + `#if defined( SHADOWMAP_TYPE_PCF )
vec2 sP=shadowCoord.xy*shadowMapSize-.5,sF=fract(sP),sT=1./shadowMapSize,sB=(floor(sP)+.5)*sT;
shadow=mix(mix(texture2DCompare(shadowMap,sB,shadowCoord.z),texture2DCompare(shadowMap,sB+vec2(sT.x,0.),shadowCoord.z),sF.x),mix(texture2DCompare(shadowMap,sB+vec2(0.,sT.y),shadowCoord.z),texture2DCompare(shadowMap,sB+sT,shadowCoord.z),sF.x),sF.y);
` + s.slice(b);
}
// tipo: mundo | folha | chao | via
function matPBR(tipo, par = {}, camada = 0, faixa = 0) {
  const { longe, ...resto } = par;
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, vertexColors: tipo !== 'via', ...resto });
  m.customProgramCacheKey = () => 'mat' + (par.longe ? 'L' : '') + tipo + camada + faixa + (Mat.leve ? 'l' : ''); m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tM: { value: Mat.cor }, tN: { value: Mat.rel }, med: { value: Mat.med }, tR: { value: ruidoTex() }, ...Mat.u }); const geo = tipo === 'mundo' || tipo === 'folha', rel = !Mat.leve;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec2 vP;varying vec3 vW;uniform float tempo;uniform vec3 perto;${geo ? 'attribute vec2 uvm;attribute float cam;flat varying float vC;' : ''}${tipo === 'via' ? 'attribute vec2 uvm;attribute vec2 lar;varying vec2 vL;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n{vec4 w=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nw=instanceMatrix*w;\n#endif\nvW=(modelMatrix*w).xyz;}${geo ? 'vP=uvm;vC=cam;' : tipo === 'via' ? 'vP=uvm;vL=lar;' : ''}${tipo === 'folha' ? 'if(cam>11.5&&cam<12.5||cam>22.5){float f=sin(tempo*1.7+vW.x*.35+vW.z*.3)+.5*sin(tempo*4.3+vW.x*1.7+position.y*2.);transformed.xz+=f*.012*max(position.y,.3)*(cam>23.5?uvm.y*2.:1.);}' + (par.longe ? '{vec2 k=(modelMatrix*instanceMatrix[3]).xz-perto.xy;transformed*=step(perto.z*perto.z,dot(k,k));}' : '') : ''}`);
    const amostra = { mundo: `float cm=floor(vC+.5);vec3 uv3=vec3(vP.x,1.-vP.y,cm);vec4 tx=texture(tM,uv3),td=texture(tN,uv3);diffuseColor.rgb*=tx.rgb;float vidro=(abs(cm-4.)<.5||abs(cm-10.)<.5)?1.-smoothstep(.1,.25,td.b):0.;if(vidro>.5)diffuseColor.rgb=tx.rgb;
if(abs(cm-1.)<.5||cm<.5||abs(cm-8.)<.5){float suj=smoothstep(.45,.85,fb(vW.xz*.7+vec2(vW.y*.35,vW.y*.2)));diffuseColor.rgb*=mix(vec3(1.),vec3(.84,.77,.68),suj*.6*(cm<.5?.5:1.));}
if(abs(cm-2.)<.5)diffuseColor.rgb*=.82+.36*fb(vW.xz*.23);`,
      folha: `float cm=floor(vC+.5);vec3 uv3=vec3(vP.x,1.-vP.y,cm);vec4 tx=texture(tM,uv3),td=texture(tN,uv3);bool fo=abs(cm-12.)<.5||cm>22.5;diffuseColor.rgb*=tx.rgb*(fo?1.9:1.);if(fo){float a=td.b;vec2 g=fwidth(vP*${'1024.'});float l=max(0.,.5*log2(max(dot(g,g),1.)));a*=1.+l*.22;a=clamp((a-.5)/max(fwidth(a),.0001)+.5,0.,1.);if(a<.1)discard;diffuseColor.a=a;}float vidro=0.;`,
      chao: `vec2 P=vW.xz;float r1=fb(P*.045),r2=fb(P*.21+11.);vec3 vcC=diffuseColor.rgb;float verde=smoothstep(.02,.16,vcC.g-vcC.r*.72);float g=smoothstep(.32,.68,verde*.75+r1*.5+r2*.35-.28);float dist=length(vViewPosition);
vec3 A=texture(tM,vec3(P/3.4,16.)).rgb/med[16],B=texture(tM,vec3(P/2.6,17.)).rgb/med[17],C=texture(tM,vec3(mat2(.8,.6,-.6,.8)*P/13.,16.)).rgb/med[16];vec4 na=texture(tN,vec3(P/3.4,16.)),nb=texture(tN,vec3(P/2.6,17.));
float ped=smoothstep(.62,.72,r2+.25*(na.a-.5))*(1.-g);vec3 S=texture(tM,vec3(P/2.2,18.)).rgb/med[18];vec4 ns3=texture(tN,vec3(P/2.2,18.));vec3 base=mix(A*mix(vec3(1.),C,.7),S*vec3(.94,.97,1.02),ped*.6);
vec3 det=mix(base,B*vec3(.86,.96,.72)*(.8+.4*r2),g);vec4 td=mix(mix(na,ns3,ped*.6),nb,g);diffuseColor.rgb=vcC*mix(det,vec3(1.),smoothstep(120.,700.,dist)*.6)*(.80+.4*r1);td.b=.95;float vidro=0.;`,
      via: camada === 4 ? 'vec2 P=vP;vec3 uv3=vec3(P,22.),nf=cross(dFdx(vW),dFdy(vW));if(abs(nf.y)<.6*length(nf))uv3=vec3((vW.x+vW.z)/2.,vW.y/2.,8.);vec4 tx=texture(tM,uv3),td=texture(tN,uv3);diffuseColor.rgb=tx.rgb*vec3(1.05,1.,.93)*(.85+.3*fb(vW.xz*.6));float vidro=0.;'
        : `float w=vL.x,u=vP.x*w,v=vP.y;float cap=step(w,.01);vec2 P=mix(vec2(u,v),vW.xz,cap);float bd=mix(min(vP.x,1.-vP.x)*w,(.5-length(vP-.5))*7.,cap);float r1=fb(vW.xz*.33),r2=fb(vW.xz*1.9+5.);`
        + (faixa < 2 ? `vec3 uv3=vec3(P/4.,19.);vec4 tx=texture(tM,uv3),td=texture(tN,uv3);vec3 k=tx.rgb*(.82+.4*r1);float rod=exp(-pow((abs(vP.x-.5)*w-w*.25)/.42,2.))*(1.-cap);k*=1.-.13*rod;td.b-=.10*rod;
float po=smoothstep(.9,.0,bd+r2*.9-.35);k=mix(k,vec3(.40,.27,.155)*(.7+.6*r2),po*.85*(1.-cap*.94));float aa=fwidth(u)+.004,gst=smoothstep(.30,.62,fb(vW.xz*3.1)+.18*td.a);float fx=0.;vec3 tinta=vec3(.78);`
          + (faixa === 0 ? `float ed=abs(bd-.38);fx=(1.-smoothstep(.055,.055+aa,ed))*(1.-cap);float cx=abs(u-w*.5);float am=(1.-smoothstep(.06,.06+aa,cx))*(1.-cap)*(1.-smoothstep(3.95,4.05,mod(v,12.)));if(am>fx){fx=am;tinta=vec3(.80,.50,.05);}` : '')
          + `float zb=vL.y;float aw=fwidth(zb)+.01;if(zb<90.&&cap<.5){float l=smoothstep(4.-aw,4.,zb)*(1.-smoothstep(7.,7.+aw,zb));float br=fract(u/.9);float f2=fwidth(u)/.9+.01;fx=max(fx,l*smoothstep(0.,f2,br)*(1.-smoothstep(.5,.5+f2,br))*step(.35,bd));float ret=smoothstep(8.2-aw,8.2,zb)*(1.-smoothstep(8.6,8.6+aw,zb))*step(vP.x,.5);fx=max(fx,ret*step(.35,bd));}
k=mix(k,tinta*(.8+.25*tx.g/.09*.3),fx*gst*.92);td.b=mix(td.b,.62,fx*gst);diffuseColor.rgb=k*vec3(1.14,1.,.83);diffuseColor.a=smoothstep(.0,.28,bd+(r2-.5)*.35+.06);`
          : faixa === 2 ? `vec3 uv3=vec3(P.yx/2.4,20.);vec4 tx=texture(tM,uv3),td=texture(tN,uv3);td.rg=td.gr;vec3 k=tx.rgb*(.8+.45*r1);float po=smoothstep(.55,1.05,r1*.7+r2*.35+(1.-smoothstep(0.,1.2,bd))*.55-td.a*.25);k=mix(k,vec3(.34,.235,.14)*(.7+.6*r2),po*.8);diffuseColor.rgb=k;diffuseColor.a=smoothstep(.0,.2,bd+(r2-.5)*.2+.06);`
            : `float cl=${faixa === 5 ? '18.' : '21.'};vec3 uv3=vec3(P/${faixa === 5 ? '3.' : '3.6'},cl);vec4 tx=texture(tM,uv3),td=texture(tN,uv3);vec3 k=tx.rgb*(.8+.4*r1);float rod=exp(-pow((abs(vP.x-.5)*w-.85+.25*(fb(vec2(v*.12,3.))-.5))/.34,2.))*(1.-cap);k=mix(k,k*vec3(1.16,1.13,1.08),rod*${faixa === 5 ? '0.' : '.8'});float mt=exp(-pow((vP.x-.5)*w/.32,2.))*smoothstep(.45,.7,r1)*(1.-cap);k=mix(k,vec3(.19,.17,.07)*(.6+.8*r2),mt*.55);td.rg=mix(td.rg,vec2(.502),rod*.6);diffuseColor.rgb=k;diffuseColor.a=smoothstep(.0,.9,bd+(r2-.5)*1.1+(r1-.5)*.6);`) + 'float vidro=0.;' }[tipo];
    let f = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL_BASE + (geo ? 'flat varying float vC;' : '') + (tipo === 'via' ? 'varying vec2 vL;' : '')).replace('#include <map_fragment>', '')
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + amostra + (geo ? '' : 'float poca=molh*smoothstep(.56,.66,fb(vW.xz*.16+31.))*smoothstep(.55,.35,td.a);diffuseColor.rgb*=1.-molh*.38-poca*.2;'))
      .replace('#include <roughnessmap_fragment>', geo ? 'float roughnessFactor=mix(td.b,td.b*.55,molh);' + (tipo === 'folha' ? 'if(fo)roughnessFactor=.62;' : '') : 'float roughnessFactor=mix(td.b,td.b*.55,molh);roughnessFactor=mix(roughnessFactor,.05,poca);')
      .replace('#include <emissivemap_fragment>', tipo === 'mundo' ? 'if(vidro>.5&&luzN>0.){float a=hh(floor(vW.xz/7.)+floor(vW.y/3.2));totalEmissiveRadiance+=vec3(1.,.62,.28)*step(.42,a)*luzN*(.35+.9*a)*(.55+tx.g*3.);}' : '');
    if (rel) f = f.replace('#include <normal_fragment_maps>', tipo === 'chao' ? 'normal=relevo(normal,P,(td.rg*2.-1.004)*vec2(1.,1.)*(1.-smoothstep(60.,160.,dist)));' : tipo === 'via' ? 'normal=relevo(normal,P,(td.rg*2.-1.004)' + (camada === 4 ? '' : '*(1.-poca)') + ');' : (tipo === 'folha' ? 'normal*=fo?faceDirection:1.;' : '') + 'normal=relevo(normal,vP,(td.rg*2.-1.004)*vec2(1.,1.)' + (tipo === 'folha' ? '*(fo?.35:1.)' : '') + ');');
    else if (tipo === 'folha') f = f.replace('#include <normal_fragment_maps>', 'normal*=fo?faceDirection:1.;');
    if (tipo === 'folha') f = f.replace('#include <opaque_fragment>', '#if NUM_DIR_LIGHTS > 0\nif(fo){float tl=pow(saturate(dot(normalize(vViewPosition),-directionalLights[0].direction)),3.);outgoingLight+=diffuseColor.rgb*directionalLights[0].color*vec3(.9,1.,.35)*(.06+.30*tl);}\n#endif\n#include <opaque_fragment>'); s.fragmentShader = f;
  }; return m;
}
function sombraFolha() { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: 2 }); m.onBeforeCompile = s => { s.uniforms.tN = { value: Mat.rel }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uvm;attribute float cam;varying vec2 vP;flat varying float vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=uvm;vC=cam;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray;uniform sampler2DArray tN;varying vec2 vP;flat varying float vC;').replace('#include <map_fragment>', 'if((vC>11.5&&vC<12.5||vC>22.5)&&texture(tN,vec3(vP.x,1.-vP.y,floor(vC+.5))).b<.45)discard;'); }; return m; }

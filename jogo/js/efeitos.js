// Efeitos: relva e pedrinhas instanciadas na placa de vídeo, reflexo planar da água e correção de cor.
'use strict';
const ESTILOS = { sertao: 'Quente', cinema: 'Cinema', natural: 'Natural', antigo: 'Filme antigo' };
const Fx = {
  relva: true, espelho: true, volume: true, brilho: true, foco: true, rastro: true, sombra: true, refracao: true, particulas: true, objetos: true, filme: true, letreiros: true, estilo: 'cinema', eco: 0, K: ['relva', 'espelho', 'volume', 'brilho', 'foco', 'rastro', 'sombra', 'refracao', 'particulas', 'objetos', 'filme', 'letreiros'],
  ler() { try { const s = JSON.parse(localStorage.getItem('canapi_fx') || '{}'); for (const k of this.K) if (typeof s[k] === 'boolean') this[k] = s[k]; if (s.v2 && ESTILOS[s.estilo]) this.estilo = s.estilo; } catch (e) { } },
  guardar() { try { const o = { v2: 1, estilo: this.estilo }; for (const k of this.K) o[k] = this[k]; localStorage.setItem('canapi_fx', JSON.stringify(o)); } catch (e) { } },
  aplicar() { const q = Mundo.q; Pos.br = this.brilho; Pos.vo = this.volume && q > 0 && !this.eco; Relva.nivel(this.relva && (q || !cel0) ? q : -1); Espelho.pode = this.espelho && q > 0 && !this.eco; if (!Espelho.pode) Espelho.soltar(); Pos.le = (this.foco || this.rastro) && q > 0 && !this.eco; if (Mundo.sol) Mundo.sol.shadow.radius = this.sombra && !this.eco && Carga.n < 3 && q > (cel0 ? 1 : 0) ? 3 : 1.1; Objetos.on = this.objetos; Letreiros.on = this.letreiros; Objetos.x = 1e9; LUT.chave = ''; },
  trocar(k) { this[k] = !this[k]; this.eco = 0; this.guardar(); this.aplicar(); }
};
function menuEfeitos() {
  const s = (k, min) => Mundo.q < min ? (min > 1 ? cel0 ? 'tocar liga o Full HD' : 'só em Full HD' : cel0 ? 'tocar liga o HD' : 'a partir de HD+') : Fx[k] ? (Fx.eco && min ? 'Pausado: poupando fps' : 'Ligado') : 'Desligado', E = Object.keys(ESTILOS), l = (i, n, k, min = 0) => [`[[i:${i}]] ${n}`, s(k, min), () => { if (Mundo.q < min) { Fx[k] = true; Fx.guardar(); definirQ(min, 1); } else Fx.trocar(k); menuEfeitos(); }];
  UI.menu('Efeitos visuais', [['[[i:qualidade]] Cor da imagem', ESTILOS[Fx.estilo], () => { Fx.estilo = E[(E.indexOf(Fx.estilo) + 1) % E.length]; Fx.guardar(); LUT.chave = ''; LUT.att(); menuEfeitos(); }], l('mapa', 'Relva e pedrinhas', 'relva'), l('gas', 'Brilho das luzes', 'brilho'), l('tela', 'Reflexos na água', 'espelho', 1), l('refracao', 'Refração da água', 'refracao', 1), l('raios', 'Luz volumétrica', 'volume', 1), l('sombra', 'Sombras suaves', 'sombra', cel0 ? 2 : 1), l('foco', 'Profundidade de campo', 'foco', 1), l('rastro', 'Desfoque de movimento', 'rastro', 1), l('filme', 'Película: grão e dispersão da lente', 'filme', 1), l('particulas', 'Partículas no ar', 'particulas'), l('objetos', 'Objetos nas calçadas', 'objetos', 1), l('letreiros', 'Letreiros luminosos', 'letreiros'), ['[[i:voltar]] Voltar', '', opcoes]]);
}

/* ---------- instanciamento procedural: a placa de vídeo decide lugar, giro e tamanho de cada planta a partir de um sorteio fixo por ponto do mapa ---------- */
const Relva = {
  N: 128, P: .8, R: 0, lista: [], u: { tC: { value: null }, eu: { value: new THREE.Vector4() }, pe: { value: new V3() }, centro: { value: new THREE.Vector2() }, raio: { value: 20 }, verde: { value: 0 }, fio: { value: 0 } }, cx: 1e9, cz: 1e9, pend: [], ip: 0,
  iniciar() {
    const n = this.N; this.d = new Float32Array(n * n * 4); this.dono = new Int32Array(n * n * 2).fill(1 << 30); this.t = new THREE.DataTexture(this.d, n, n, THREE.RGBAFormat, THREE.FloatType); this.t.minFilter = this.t.magFilter = THREE.NearestFilter; this.t.needsUpdate = true; this.u.tC.value = this.t;
    const folhas = () => { const p = [], q = [], ix = []; for (let i = 0; i < 6; i++) { const a = i * 2.4, r = .05 + i * .028, cx = Math.cos(a) * r, cz = Math.sin(a) * r, w = .013 + (i % 3) * .004, h = .62 + (i * 37 % 10) / 26, dx = -Math.sin(a * 1.7) * w, dz = Math.cos(a * 1.7) * w, tx = Math.cos(a) * .16, tz = Math.sin(a) * .16, v = (k, s) => { p.push(cx + tx * k * k + dx * s * (1 - k * .55), k * h, cz + tz * k * k + dz * s * (1 - k * .55)); q.push(k, i / 6); }; v(0, -1); v(0, 1); v(.55, -1); v(.55, 1); p.push(cx + tx, h, cz + tz); q.push(1, i / 6); const b = i * 5; ix.push(b, b + 1, b + 2, b + 2, b + 1, b + 3, b + 2, b + 3, b + 4); } return [p, q, ix]; };
    const pedra = () => { const g = new THREE.IcosahedronGeometry(1, 0).attributes.position, p = [], q = []; for (let i = 0; i < g.count; i++) { const x = g.getX(i), y = g.getY(i), z = g.getZ(i), k = .75 + .4 * hash2(Math.round(x * 9), Math.round(z * 9 + y * 31)); p.push(x * k, y * k * .62 + .25, z * k * .8); q.push(.5, 0); } return [p, q]; };
    this.a = this.malha(folhas(), 0); this.b = this.malha(pedra(), 1); this.nivel(-1);
  },
  malha([p, q, ix], pedra) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const nn = new Float32Array(p.length); if (pedra) { const b = new THREE.BufferGeometry(); b.setAttribute('position', g.attributes.position); b.computeVertexNormals(); nn.set(b.attributes.normal.array); } else for (let i = 1; i < nn.length; i += 3) nn[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('alt', new THREE.Float32BufferAttribute(q, 2)); g.instanceCount = 0; if (ix) g.setIndex(ix); const lug = new THREE.InstancedBufferAttribute(new Float32Array(2), 2); g.setAttribute('lug', lug);
    const m = new THREE.MeshStandardMaterial({ roughness: pedra ? .9 : .75, metalness: 0, side: pedra ? 0 : 2 }), passo = { value: 1 }; m.customProgramCacheKey = () => 'relva' + pedra; m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u, { passo, tempo: Mat.u.tempo });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
uniform highp sampler2D tC;uniform vec4 eu;uniform vec3 pe;uniform vec2 centro;uniform float raio,passo,tempo,verde;attribute vec2 alt,lug;varying vec3 vCor;
vec3 sorte(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
vec4 cel(vec2 c){return texelFetch(tC,ivec2(mod(c,${this.N}.)),0);}
mat2 gG;float gE=0.;vec3 gB;`)
        .replace('#include <beginnormal_vertex>', `vec2 iC=lug;vec3 s1=sorte(iC+${pedra ? '71.' : '3.'}),s2=sorte(iC+${pedra ? '113.' : '37.'});
vec2 iP=(iC+.5+(s1.xy-.5)*.95)*passo,gc=iP/${this.P}-.5,g0=floor(gc),gf=gc-g0;vec4 c0=cel(g0),c1=cel(g0+vec2(1.,0.)),c2=cel(g0+vec2(0.,1.)),c3=cel(g0+1.),cc=cel(floor(iP/${this.P}));
float iD=length(iP-eu.xz),dens=${pedra ? 'cc.a' : 'min(min(c0.g,c1.g),min(c2.g,c3.g))'};gE=step(s1.z,dens)*(1.-smoothstep(raio*.68,raio,iD+s2.x*raio*.12));
gB=vec3(iP.x,mix(mix(c0.r,c1.r,gf.x),mix(c2.r,c3.r,gf.x),gf.y),iP.y);float iA=s2.y*6.2832;gG=mat2(cos(iA),sin(iA),-sin(iA),cos(iA));
vec3 iK=floor(mod(vec3(cc.b/65536.,cc.b/256.,cc.b),256.))/255.;
${pedra ? 'gE*=.03+.10*s2.z*s2.z;vCor=mix(iK*1.15,vec3(.36,.33,.29),.55)*(.75+.5*s2.x);'
          : 'gE*=.38+.5*s2.z*s2.z+.15*verde;float vd=clamp(verde*1.15+(s2.x-.5)*.5,0.,1.);vCor=mix(iK*vec3(1.35,1.32,1.1),mix(vec3(.46,.36,.17),vec3(.17,.25,.055),vd),.72)*mix(.62,1.2,alt.x)*(.82+.36*s2.y);if(s2.z>.93&&alt.x>.9&&verde>.25)vCor=mix(vec3(.85,.62,.06),vec3(.62,.16,.42),step(.5,s1.x));'}
#include <beginnormal_vertex>\nobjectNormal.xz=gG*objectNormal.xz;${pedra ? '' : 'objectNormal=normalize(vec3((gG*position.xz)*.9,1.));objectNormal=objectNormal.xzy;'}`)
        .replace('#include <begin_vertex>', `vec3 transformed=vec3(gG*position.xz,position.y).xzy*gE;
${pedra ? '' : `float k2=alt.x*alt.x;transformed.xz+=vec2(sin(tempo*1.6+gB.x*.33+gB.z*.27)+.4*sin(tempo*4.1+gB.x*1.3),cos(tempo*1.3+gB.z*.4)*.5)*.055*k2*gE;vec2 af=gB.xz-pe.xy;float ad=length(af),am=(1.-smoothstep(pe.z*.35,pe.z,ad))*k2;transformed.xz+=af/max(ad,.05)*am*.28*gE;transformed.y*=1.-am*.6;`}transformed+=gB;if(gE<=0.)transformed=vec3(0.,-9999.,0.);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCor;uniform float fio;').replace('#include <color_fragment>', 'diffuseColor.rgb=vCor;' + (pedra ? '' : 'float tl=1.;')).replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a=fio>.5?1.:' + (pedra ? '.45;' : '.1;') + '// fio fino demais para a oclusão de ambiente').replace('#include <normal_fragment_begin>', pedra ? '#include <normal_fragment_begin>' : 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;');
    }; const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.receiveShadow = true; o.matrixWorldAutoUpdate = false; o.passo = passo; cena3.add(o); return o;
  },
  nivel(q) { this.q = q; this.u.fio.value = q > 0 ? 0 : 1; /* sem o acabamento de imagem o alfa vai direto para a tela */ const f = (o, r, p) => { const l = Math.ceil(r / p) * 2 + 2; o.passo.value = p; o.tem = r > 0; o.geometry.instanceCount = 0; if (r > 0) { const a = new THREE.InstancedBufferAttribute(new Float32Array(l * l * 2), 2); a.setUsage(THREE.DynamicDrawUsage); o.geometry.dispose(); o.geometry.setAttribute('lug', a); o.geometry._maxInstanceCount = undefined; } o.visible = r > 0; }; this.lx = 1e9; this.R = q < 0 ? 0 : cel0 ? [11, 17, 24][q] * (q ? Carga.longe : 1) : [14, 24, 34][q]; f(this.a, this.R, [.62, .5, .42][Math.max(q, 0)]); f(this.b, this.R, 1.1); this.u.raio.value = this.R; },
  medir(ix, iz) { // altura, quanto cabe de capim, cor do chão e quanto cabe de pedra neste quadrado
    const n = this.N, k = ((iz % n + n) % n) * n + ((ix % n + n) % n), x = (ix + .5) * this.P, z = (iz + .5) * this.P, d = this.d, q = k * 4; d[q] = H(x, z); let c = 0, p = 0; const v = viaPerto(x, z, 9), dv = v ? v.d - v.e.w / 2 : 9, dc = densCasa(x, z);
    if (dv > (dc >= 7 ? 1.9 : .7) && !naAgua(x, z)) { colide(x, z, .25); if (!_co.n && !noZona(x, z, 1)) { const r = ruido(x / 11, z / 11), m = mataEm(x, z); c = clamp((r - .36) * 2.3 + m * .16, 0, 1) * (dc > 6 ? .3 : .88) * smooth(.4, 2.2, dv); p = .16 + .3 * smooth(.6, .35, r); } } else if (dv > -.5 && dv <= .7 && dc < 7) p = .4;
    corChao(x, z, d[q], _c); d[q + 1] = c; d[q + 2] = (clamp(_c.r * 255 | 0, 0, 255) << 16) + (clamp(_c.g * 255 | 0, 0, 255) << 8) + clamp(_c.b * 255 | 0, 0, 255); d[q + 3] = p; this.dono[k * 2] = ix; this.dono[k * 2 + 1] = iz;
  },
  escolher() { // lista as moitas que a câmera pode ver: o que está atrás, fora do alcance ou sem capim nem vai para a placa
    const x = cam.position.x, z = cam.position.z, fx = Olhar.fx, fz = Olhar.fz, novo = hyp(x - this.lx, z - this.lz) > .8 || fx * this.lfx + fz * this.lfz < .9986 || cam.fov > this.lfov + 1.5 || this.muda; if (!novo) return; this.lx = x; this.lz = z; this.lfx = fx; this.lfz = fz; this.lfov = cam.fov; this.muda = 0;
    const e = cam.matrixWorld.elements, tudo = Math.abs(e[9]) > .5, t = Math.tan(Math.min(1.5, Math.atan(Math.tan(cam.fov * PI / 360) * cam.aspect * 1.12) + .06)), n = this.N, P = this.P, D = this.d, R = this.R + 1;
    for (const [o, c] of [[this.a, 1], [this.b, 3]]) {
      const p = o.passo.value, at = o.geometry.attributes.lug, L = at.array, r = Math.ceil(R / p), ci = Math.floor(x / p), cj = Math.floor(z / p); let k = 0;
      for (let j = cj - r; j <= cj + r; j++) { const Z = (j + .5) * p, dz = Z - z, gz = (Math.floor(Z / P) % n + n) % n; for (let i = ci - r; i <= ci + r; i++) {
        const X = (i + .5) * p, dx = X - x; if (dx * dx + dz * dz > R * R) continue; if (!tudo) { const f = dx * fx + dz * fz; if (f < -2.2 || Math.abs(dx * fz - dz * fx) > Math.max(0, f) * t + 2.4) continue; }
        const gx = (Math.floor(X / P) % n + n) % n; if (D[(gz * n + gx) * 4 + c] <= 0) continue; if (k + 2 > L.length) break; L[k++] = i; L[k++] = j; } }
      o.geometry.instanceCount = k / 2; o.visible = k > 0; if (k) { at.clearUpdateRanges(); at.addUpdateRange(0, k); at.needsUpdate = true; }
    }
  },
  att() {
    if (this.q < 0) return; const n = this.N, P = this.P, e = this.u, cx = cam.position.x + Olhar.fx * this.R * .62, cz = cam.position.z + Olhar.fz * this.R * .62, ix = Math.floor(cx / P), iz = Math.floor(cz / P); e.centro.value.set(cx, cz); e.eu.value.set(cam.position.x, cam.position.y, cam.position.z, 0); e.verde.value = clamp((umidade - .1) * 1.4, 0, 1); const v = J.v; e.pe.value.set(v ? v.x : J.p.x, v ? v.z : J.p.z, v ? v.d.L * .5 : .75);
    const alto = cam.position.y - H(cam.position.x, cam.position.z) < 40; if (!alto) { this.a.visible = this.b.visible = false; this.lx = 1e9; return; }
    if (ix !== this.cx || iz !== this.cz) { this.cx = ix; this.cz = iz; const R = Math.min(n / 2 - 1, Math.ceil(this.R / P) + 3), L = []; let limpo = 0; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const a = ix + i, b = iz + j, k = ((b % n + n) % n) * n + ((a % n + n) % n); if (this.dono[k * 2] !== a || this.dono[k * 2 + 1] !== b) { const dx = a * P - cam.position.x, dz = b * P - cam.position.z; L.push([a, b, dx * dx + dz * dz]); if (this.d[k * 4 + 1] || this.d[k * 4 + 3]) { this.d[k * 4 + 1] = this.d[k * 4 + 3] = 0; limpo = 1; } } } L.sort((a, b) => a[2] - b[2]); this.pend = L; this.ip = 0; if (limpo) this.t.needsUpdate = true; }
    if (this.ip < this.pend.length) { const lim = performance.now() + (J.teste ? 1e6 : 1.2); do { const q = this.pend[this.ip++]; this.medir(q[0], q[1]); } while (this.ip < this.pend.length && ((this.ip & 7) || performance.now() < lim)); this.t.needsUpdate = true; this.muda = 1; }
    this.escolher();
  }
};

/* ---------- reflexo planar: a cena é desenhada de novo, espelhada no nível da água ---------- */
const Espelho = {
  pode: false, f: 0, y: 0, rt: null, lago: null, cam: new THREE.PerspectiveCamera(), n: 0, B: new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1),
  soltar() { this.f = Mat.u.espF.value = 0; Mat.u.tEsp.value = null; if (this.rt) { this.rt.dispose(); this.rt = null; } },
  plano() { // açude mais perto à frente; senão, o chão molhado por onde o jogador anda
    const c = cam.position, m = Mat.u.molh.value; let r = null, md = m > .1 ? 45 : 170; for (const a of acudes) { const dx = a.x - c.x, dz = a.z - c.z, d = hyp(dx, dz) - a.r; if (d < md && (d < 8 || (dx * Olhar.fx + dz * Olhar.fz) > -a.r) && c.y > a.y + .1) { md = d; r = a; } }
    if (r) return [r.y, 1, r]; if (m < .04) return null; const x = c.x + Olhar.fx * 7, z = c.z + Olhar.fz * 7, y = H(x, z) + .12; return c.y > y + .15 && c.y - y < 60 ? [y, 1, null] : null;
  },
  desenhar(cena, w, h) {
    const u = Mat.u; if (!this.pode) return; const p = this.plano(); if (!p) { this.f = u.espF.value = 0; return; } const novo = p[2] !== this.lago || !this.f; this.lago = p[2]; this.f = 1; this.y = novo || p[2] ? p[0] : lerp(this.y, p[0], .12); if (!novo && this.n++ % (Carga.n > 1 ? 3 : 2) && (Mundo.q < 2 || cel0)) return;
    const k = Mundo.q > 1 && !cel0 ? .5 : Carga.n > 1 ? .26 : .34, W = Math.max(64, w * k | 0), Q = Math.max(64, h * k | 0); if (!this.rt || this.rt.width !== W || this.rt.height !== Q) { if (this.rt) this.rt.dispose(); this.rt = new THREE.WebGLRenderTarget(W, Q, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); }
    const v = this.cam, e = cam.matrixWorld.elements, Y = this.y; v.position.set(cam.position.x, 2 * Y - cam.position.y, cam.position.z); v.up.set(e[4], -e[5], e[6]); v.lookAt(v.position.x - e[8], v.position.y + e[9], v.position.z - e[10]); v.updateMatrixWorld(); v.projectionMatrix.copy(cam.projectionMatrix); v.projectionMatrixInverse.copy(cam.projectionMatrixInverse); v.matrixWorldInverse.copy(v.matrixWorld).invert(); u.espM.value.copy(this.B).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse); u.espY.value = Y;
    { // recorte oblíquo: só entra no espelho o que está acima da água
      const pl = this.pl || (this.pl = new THREE.Plane()), c = this.v4 || (this.v4 = new THREE.Vector4()), q = this.q4 || (this.q4 = new THREE.Vector4()); pl.normal.set(0, 1, 0); pl.constant = -Y + (p[2] ? .05 : .25); pl.applyMatrix4(v.matrixWorldInverse); c.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const P = v.projectionMatrix.elements; q.set((Math.sign(c.x) + P[8]) / P[0], (Math.sign(c.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); c.multiplyScalar(2 / c.dot(q)); P[2] = c.x; P[6] = c.y; P[10] = c.z + 1; P[14] = c.w; }
    const some = [], esc = o => { if (o && o.visible) { o.visible = false; some.push(o); } }, [ci, cj] = Mundo.centro, L = p[2] ? 2 : 1; matVia.forEach(esc); esc(matAgua); if (!p[2]) esc(matChao); esc(Relva.a); esc(Relva.b); esc(Mundo.gotas); esc(matFio); for (const s of Serras.partes) esc(s.m); for (const m of distantes) esc(m); if (!p[2]) { for (const t in vegF.m) esc(vegF.m[t]); for (const t in MIUDO) esc(vegP[t]); } for (const b of blocos.values()) if (Math.max(Math.abs(b.ci - ci), Math.abs(b.cj - cj)) > L) esc(b.g); for (const g of J.gente) if (hyp(g.x - v.position.x, g.z - v.position.z) > 45 * Carga.longe) esc(g.m); for (const c of J.carros) if (hyp(c.x - v.position.x, c.z - v.position.z) > 90 * Carga.longe) esc(c.g);
    const s = rend.shadowMap.needsUpdate; rend.shadowMap.needsUpdate = false; u.espF.value = 0; u.tEsp.value = null; rend.setRenderTarget(this.rt); rend.render(cena, v); rend.shadowMap.needsUpdate = s; for (const o of some) o.visible = true; u.tEsp.value = this.rt.texture; u.espF.value = 1; return true;
  }
};

/* ---------- correção de cor: uma tabela 3D misturada conforme a hora, o clima e o estilo ---------- */
const LUT = {
  N: 24, chave: '', t: null, p: 0,
  E: { // contraste, saturação, sombras (rgb), luzes (rgb), preto levantado
    natural: [.16, 1.10, [0, 0, 0], [.012, 0, -.014], 0], sertao: [.22, 1.16, [-.006, .002, .010], [.034, .010, -.036], 0], cinema: [.34, 1.06, [-.028, .008, .034], [.050, .012, -.046], .004], antigo: [.08, .72, [.030, .012, -.004], [.026, .012, -.050], .045]
  },
  H: { ouro: [.05, .10, [.010, -.004, .010], [.045, .006, -.045], 0], noite: [.07, -.12, [-.012, .002, .026], [-.008, .002, .020], 0], chuva: [.02, -.20, [-.008, .002, .012], [-.016, .002, .016], .006], poeira: [-.05, -.10, [.024, .008, -.012], [.030, .004, -.050], .012] },
  att() {
    const sy = Math.sin((Mundo.hora - 6) / 12 * PI), n = Mundo.noite, q = v => Math.round(v * 24) / 24, w = { ouro: q(smooth(.5, .06, Math.abs(sy)) * (1 - n)), noite: q(n), chuva: q(Mundo.chuva * (1 - n * .5)), poeira: q(Mundo.poeira) }, k = Fx.estilo + Object.values(w); if (k === this.chave) return this.t; this.chave = k;
    const b = this.E[Fx.estilo], forca = Fx.estilo === 'natural' ? .35 : 1, P = [b[0], b[1], [...b[2]], [...b[3]], b[4]]; for (const m in w) { const e = this.H[m], f = w[m] * forca; P[0] += e[0] * f; P[1] += e[1] * f; P[4] += e[4] * f; for (let i = 0; i < 3; i++) { P[2][i] += e[2][i] * f; P[3][i] += e[3][i] * f; } }
    const N = this.N, d = this.d || (this.d = new Uint8Array(N * N * N * 4)), c = [0, 0, 0]; let o = 0; for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      c[0] = x / (N - 1); c[1] = y / (N - 1); c[2] = z / (N - 1); const l = c[0] * .2126 + c[1] * .7152 + c[2] * .0722, mx = Math.max(...c), mi = Math.min(...c), s = 1 + (P[1] - 1) * (P[1] > 1 ? 1 - (mx - mi) * .6 : 1), so = (1 - l) * (1 - l) * Math.min(1, l * 6 + .15), lu = l * (2 - l) * (1 - l * l * l * .6);
      for (let i = 0; i < 3; i++) { let v = l + (c[i] - l) * s; v = clamp(v, 0, 1); v = lerp(v, v * v * (3 - 2 * v), P[0]); v += P[2][i] * so * 1.6 + P[3][i] * lu; v = P[4] + v * (1 - P[4]); d[o++] = clamp(Math.round(v * 255), 0, 255); } d[o++] = 255; }
    if (!this.t) { const t = this.t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; } this.t.needsUpdate = true; return this.t;
  }
};

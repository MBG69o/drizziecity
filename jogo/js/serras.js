'use strict';
/* Serras: o relevo visto de longe (o mapa inteiro e mais 26 km em volta), os nomes dos cumes e o relevo sombreado do mapa. */
const Serras = {
  u: { sC: { value: new THREE.Vector3(1e9, 0, 0) } }, partes: [], nomes: SERRAS.nomes.map(n => ({ n: n[0], x: n[1], z: n[2], alt: n[3], d: n[4] })),
  // cor (rgb) + mata (a) e direção do terreno (rgb) + rocha (a), um ponto por vértice da grade
  texturas(alt, w, h, c, cor8, mata) {
    const A = new Uint8Array(w * h * 4), N = new Uint8Array(w * h * 4);
    for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) {
      const e = j * w, l = alt[e + Math.max(0, i - 1)], r = alt[e + Math.min(w - 1, i + 1)], t = alt[Math.max(0, j - 1) * w + i], b = alt[Math.min(h - 1, j + 1) * w + i];
      const x = (l - r) * 1.25, z = (t - b) * 1.25, y = 2 * c, q = Math.sqrt(x * x + y * y + z * z), inc = hyp(l - r, t - b) / y, o = k * 4;
      N[o] = (x / q * .5 + .5) * 255; N[o + 1] = (y / q * .5 + .5) * 255; N[o + 2] = (z / q * .5 + .5) * 255; N[o + 3] = smooth(.2, .6, inc) * 255; cor8(i, j, A, o); A[o + 3] = clamp(mata(i, j) + smooth(.1, .3, inc) * .5, 0, 1) * 255;
    }
    const T = (d, cs) => { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (cs) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
    return [T(A, 1), T(N)];
  },
  material([map, nor], x, z, w, h, c, fora) {
    const m = new THREE.MeshStandardMaterial({ map, roughness: 1 }); m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u, { tNor: { value: nor } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 sC;varying vec3 vT;varying float vD;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvT=position;${fora ? '' : 'if(max(abs(position.x-sC.x),abs(position.z-sC.y))<sC.z)transformed.y-=70.;'}`)
        // o que passa de 3,5 km é trazido para perto sem mudar de lugar na tela: cabe no alcance da câmera
        .replace('#include <project_vertex>', '#include <project_vertex>\nvD=length(mvPosition.xyz);if(vD>3500.)mvPosition.xyz*=(3500.+(vD-3500.)*.04)/vD;gl_Position=projectionMatrix*mvPosition;')
        .replace('#include <fog_vertex>', 'vFogDepth=vD;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tNor;varying vec3 vT;varying float vD;float sH(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}float sN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(sH(i),sH(i+vec2(1.,0.)),f.x),mix(sH(i+vec2(0.,1.)),sH(i+vec2(1.,1.)),f.x),f.y);}`)
        .replace('#include <map_fragment>', `vec4 sA=texture2D(map,vMapUv),sB=texture2D(tNor,vMapUv);float sP=sN(vT.xz/70.),sQ=sN(vT.xz/23.);vec3 sK=sA.rgb*(.86+.28*sP);
float sF=1.-smoothstep(1800.,7000.,vD),sM=sA.a*(.55+.7*sP);sM=mix(sM*.62,smoothstep(1.02-sM,1.2-sM,mix(.5,sN(vT.xz/9.),.9)*.65+sQ*.5),sF);
sK=mix(sK,vec3(.105,.125,.05)*(.75+.5*sQ),clamp(sM,0.,.85));float sR=sB.a*smoothstep(.42,.72,sN(vec2(vT.x+vT.z,vT.y*5.)/64.)*.6+sP*.45);sK=mix(sK,vec3(.30,.27,.235)*(.7+.6*sQ),sR*.7);diffuseColor.rgb*=sK;`)
        .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(sB.xyz*2.-1.,0.)).xyz);');
    }; m.customProgramCacheKey = () => 'serra' + (fora ? 1 : 0); return m;
  },
  malha(alt, x0, z0, w, h, c, P, mat, baixa, pula) { // a grade em pedaços: só se desenha o que está na frente
    const nx = Math.ceil((w - 1) / P), nz = Math.ceil((h - 1) / P), p = new Float32Array((nx + 1) * (nz + 1) * 3), uv = new Float32Array((nx + 1) * (nz + 1) * 2), T = 48;
    for (let j = 0, k = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, k++) { const a = Math.min(w - 1, i * P), b = Math.min(h - 1, j * P), x = x0 + a * c, z = z0 + b * c; p[k * 3] = x; p[k * 3 + 1] = alt[b * w + a] - baixa(x, z); p[k * 3 + 2] = z; uv[k * 2] = (a + .5) / w; uv[k * 2 + 1] = (b + .5) / h; }
    const ap = new THREE.BufferAttribute(p, 3), au = new THREE.BufferAttribute(uv, 2), an = new THREE.BufferAttribute(new Int8Array(p.length).map((_, i) => i % 3 === 1 ? 127 : 0), 3, true);
    for (let J = 0; J < nz; J += T) for (let I = 0; I < nx; I += T) { const lista = s => { const ix = []; for (let j = J; j < Math.min(nz, J + T); j += s) for (let i = I; i < Math.min(nx, I + T); i += s) { const k = j * (nx + 1) + i, a = Math.min(nx - i, s), b = Math.min(nz - j, s) * (nx + 1); if (pula && pula(p[k * 3], p[k * 3 + 2], P * c)) continue; ix.push(k, k + b, k + a, k + a, k + b, k + b + a); } return new THREE.BufferAttribute(new Uint32Array(ix), 1); }, ix = lista(1);
      if (!ix.count) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', ap); g.setAttribute('uv', au); g.setAttribute('normal', an); g.setIndex(ix); const m = new THREE.Mesh(g, mat), L = T * P * c; m.frustumCulled = false; m.matrixAutoUpdate = false; m.receiveShadow = false; m.matrixWorldAutoUpdate = false; cena.add(m); this.partes.push({ m, x: x0 + I * P * c + L / 2, z: z0 + J * P * c + L / 2, r: L * .75, ix, leve: pula ? ix : lista(2) }); }
  },
  criar() {
    const S8 = v => Math.round(255 * (v < .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055)), base = _c.copy(OCRE).lerp(MATO, .3).clone(), pal = CHAO.p.map(c => [base.r, base.g, base.b].map((b, i) => S8(clamp((b + (c[i] - b) * .82) * .9, 0, 1)))), w = RV.w, h = RV.h;
    const dentroC = (i, j, A, o) => { const c = pal[CHAO.ix[j * w + i]]; A[o] = c[0]; A[o + 1] = c[1]; A[o + 2] = c[2]; }, MT = [.2, .36, .6, .95], mt = (i, j) => { const x = BX + i * CEL, z = BZ + j * CEL; return (MT[mataEm(x - 15, z - 15)] + MT[mataEm(x + 15, z - 15)] + MT[mataEm(x - 15, z + 15)] + MT[mataEm(x + 15, z + 15)]) / 4; };
    this.malha(ALT, BX, BZ, w, h, CEL, 2, this.material(this.texturas(ALT, w, h, CEL, dentroC, mt), BX, BZ, w, h, CEL, 0), () => 3);
    const F = SERRAS, fa = Float32Array.from(new Int16Array(bytes(F.b).buffer), v => v / 10), md = [0, 0, 0]; for (let i = 0, n = 0; i < CHAO.ix.length; i += 997) { const c = pal[CHAO.ix[i]]; n++; for (let k = 0; k < 3; k++) md[k] += (c[k] - md[k]) / n; }
    const perto = (x, z) => [clamp(Math.round((x - BX) / CEL), 0, w - 1), clamp(Math.round((z - BZ) / CEL), 0, h - 1)], T = [0, 0, 0, 0];
    this.malha(fa, F.x, F.z, F.w, F.h, F.c, 1, this.material(this.texturas(fa, F.w, F.h, F.c, (i, j, A, o) => { const x = F.x + i * F.c, z = F.z + j * F.c, [a, b] = perto(x, z), d = hyp(x - BX - a * CEL, z - BZ - b * CEL), k = smooth(0, 2500, d), v = .84 + .32 * ruido(x / 1900 + 9, z / 1900); dentroC(a, b, T, 0); for (let q = 0; q < 3; q++) A[o + q] = lerp(T[q], md[q] * v, k); }, (i, j) => smooth(.4, .8, ruido(i / 6 + 3, j / 6)) * .5 + .25), F.x, F.z, F.w, F.h, F.c, 1), (x, z) => x > BX && x < BX1 && z > BZ && z < BZ1 ? 22 : 0, (x, z, L) => x > BX && z > BZ && x + L < BX1 && z + L < BZ1);
  },
  qualidade(q) { for (const p of this.partes) p.m.geometry.setIndex(q ? p.ix : p.leve); }, // na qualidade baixa, um quarto dos triângulos
  centro(x, z, R) { this.u.sC.value.set(x, z, R); },
  att(cam) {
    const O = Olhar, t = Math.tan(cam.fov * PI / 360) * cam.aspect * 1.12, k = Math.sqrt(1 + t * t); for (const p of this.partes) { if (O.tudo) { p.m.visible = true; continue; } const x = p.x - O.x, z = p.z - O.z, f = x * O.fx + z * O.fz, l = Math.abs(x * O.fz - z * O.fx); p.m.visible = f > -p.r && l < Math.max(0, f) * t + p.r * k; }
  },
  perto(x, z) { let r = null, m = 1100; if (H(x, z) < 200) return r; for (const s of this.nomes) { const d = hyp(s.x - x, s.z - z); if (d < m && H(x, z) + 200 > s.alt - 130) { m = d; r = s; } } return r; }, // só para quem está mesmo em cima da serra
  sombra() { // relevo sombreado e cores por altitude, para os mapas
    if (this.cv) return this.cv; const w = RV.w, h = RV.h, cv = this.cv = document.createElement('canvas'), c = cv.getContext('2d'), F = [[230, 214, 176], [226, 200, 150], [203, 166, 116], [166, 128, 92], [140, 116, 100]];
    cv.width = w; cv.height = h; const I = c.createImageData(w, h), E = I.data; for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) { const l = ALT[j * w + Math.max(0, i - 1)], r = ALT[j * w + Math.min(w - 1, i + 1)], t = ALT[Math.max(0, j - 1) * w + i], b = ALT[Math.min(h - 1, j + 1) * w + i], s = clamp(1 + ((r - l) + (b - t)) * .011, .5, 1.22), q = clamp((ALT[k] - 40) / 420, 0, 1) * 3.999, a = q | 0, f = q - a; for (let n = 0; n < 3; n++) E[k * 4 + n] = Math.min(255, lerp(F[a][n], F[a + 1][n], f) * s); E[k * 4 + 3] = 255; }
    c.putImageData(I, 0, 0); return cv;
  }
};

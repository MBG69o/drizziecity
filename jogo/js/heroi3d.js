// Herói importado: qualquer boneco .glb em pé ganha o esqueleto do Zé (pesos copiados da superfície mais próxima).
'use strict';
const Heroi = {
  ativo: null, giro: 0, dados: null,
  bd() { return new Promise((ok, no) => { const r = indexedDB.open('canapi', 1); r.onupgradeneeded = () => r.result.createObjectStore('m'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); },
  async guarda(v) { const b = await this.bd(); return new Promise((ok, no) => { const t = b.transaction('m', 'readwrite'); v ? t.objectStore('m').put(v, 'heroi') : t.objectStore('m').delete('heroi'); t.oncomplete = ok; t.onerror = () => no(t.error); }); },
  async le() { const b = await this.bd(); return new Promise((ok, no) => { const r = b.transaction('m').objectStore('m').get('heroi'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); },
  async abrir() { // 1º o que o jogador escolheu; 2º o arquivo modelos/heroi.glb da pasta do jogo
    let v = null; try { v = await this.le(); } catch (e) { } if (v && v.original) return; if (!v && location.protocol !== 'file:') try { const r = await fetch('modelos/heroi.glb'); if (r.ok) { const b = await r.arrayBuffer(); if (new DataView(b).getUint32(0, true) === 0x46546C67) v = { b, giro: 0 }; } } catch (e) { }
    if (v && v.b) try { this.giro = v.giro || 0; await this.vestir(v.b); } catch (e) { console.warn('herói importado:', e.message); }
  },
  menu() {
    const L = [['Escolher arquivo .glb', '', () => { const a = $('arqHeroi'); a.value = ''; a.onchange = () => { if (a.files[0]) this.escolher(a.files[0]); }; a.click(); }]]; if (this.ativo) L.push(['Está de costas ou de lado? Girar', this.giro * 90 + '°', async () => { this.giro = (this.giro + 1) % 4; await this.vestir(this.dados); this.guarda({ b: this.dados, giro: this.giro }).catch(() => { }); this.menu(); }]); if (this.ativo) L.push(['Voltar ao Zé Drizzie original', '', () => { this.tirar(); this.guarda({ original: 1 }).catch(() => { }); this.menu(); }]); L.push(['Voltar', '', opcoes]);
    UI.menu('Aparência do herói', L); $('menuS').textContent = 'Use um boneco 3D em pé, de braços abertos ou soltos, no formato GLB. O arquivo fica só neste aparelho.';
  },
  async escolher(f) { try { const b = await f.arrayBuffer(); this.giro = 0; await this.vestir(b); let ok = 1; try { await this.guarda({ b, giro: 0 }); } catch (e) { ok = 0; } this.menu(); $('menuS').textContent = ok ? 'Herói trocado e guardado neste aparelho.' : 'Herói trocado. Este navegador não deixou guardar: escolha de novo na próxima vez.'; } catch (e) { this.menu(); $('menuS').textContent = 'Não deu para usar este arquivo: ' + e.message; } },
  tirar() { this.ativo = null; const p = J.p, m = Gente.mod[p.op.mod]; p.glb = null; this.troca(p, p.G.a, matPovo(), m); p.lod = 0; p.cabeca(); },
  troca(p, geo, mat, m) {
    const v = p.m, n = new THREE.SkinnedMesh(geo, mat), t = p.armaT; p.armaT = undefined; p.am = null; p.ch = null; p.m = n; p.B = esqueletoGente(m, n); p.B[0].position.y = m.hq; n.castShadow = n.receiveShadow = true; n.scale.copy(v.scale); n.visible = v.visible; n.frustumCulled = false; if (v.parent) { v.parent.add(n); v.parent.remove(v); } n.position.copy(v.position); n.rotation.copy(v.rotation); v.skeleton.dispose(); p.arma(t);
  },
  async vestir(b) {
    if (b.byteLength < 20 || new DataView(b).getUint32(0, true) !== 0x46546C67) throw new Error('não é um GLB.'); const g = await new Promise((ok, no) => new THREE.GLTFLoader().parse(b.slice(0), '', ok, e => { const s = String(e && e.message || e); no(new Error(/draco|meshopt|ktx|basisu/i.test(s) ? 'ele está comprimido (Draco, Meshopt ou KTX2). Exporte sem compressão.' : s)); }));
    const p = J.p, R = this.montar(g.scene, Gente.mod[p.op.mod]); p.glb = R.m; this.troca(p, R.g, R.mat, R.m); this.ativo = 1; this.dados = b;
  },
  montar(cena, H0) {
    // 1. junta as malhas na pose em que vieram
    cena.updateMatrixWorld(true); const P = [], N = [], U = [], C = [], I = [], mats = [], gr = [], v = new V3(), nm = new THREE.Matrix3(); cena.traverse(o => {
      if (!o.isMesh) return; const g = o.geometry, a = g.attributes.position; if (!g.attributes.normal) g.computeVertexNormals(); const n = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color, base = P.length / 3; nm.getNormalMatrix(o.matrixWorld); if (o.isSkinnedMesh) o.skeleton.update();
      for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); if (o.isSkinnedMesh) o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); U.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); C.push(c ? c.getX(i) : 1, c ? c.getY(i) : 1, c ? c.getZ(i) : 1); }
      const s = I.length, q = g.index; if (q) for (let i = 0; i < q.count; i++) I.push(base + q.getX(i)); else for (let i = 0; i < a.count; i++) I.push(base + i); const m = Array.isArray(o.material) ? o.material[0] : o.material; gr.push([s, I.length - s, mats.length]); const k = m.isMeshStandardMaterial ? m.clone() : new THREE.MeshStandardMaterial({ map: m.map, color: m.color, roughness: .8 }); k.vertexColors = !!c; k.envMapIntensity = 1; if (k.map) k.map.anisotropy = 8; mats.push(k);
    });
    const nv = P.length / 3; if (!nv || !I.length) throw new Error('não achei nenhuma malha 3D nele.'); if (nv > 700000) throw new Error('ele tem polígonos demais (' + Math.round(nv / 1000) + ' mil pontos). Exporte com até 100 mil faces.');
    // 2. põe em pé, no tamanho do Zé, olhando para a frente
    for (let k = 0; k < this.giro; k++) for (let i = 0; i < nv; i++) for (const A of [P, N]) { const x = A[i * 3]; A[i * 3] = A[i * 3 + 2]; A[i * 3 + 2] = -x; }
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < nv; i++) for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], P[i * 3 + a]); mx[a] = Math.max(mx[a], P[i * 3 + a]); } const alt = mx[1] - mn[1]; if (alt < Math.max(mx[0] - mn[0], mx[2] - mn[2]) * .7) throw new Error('o boneco não parece estar em pé.');
    const pe = H0.J[0][1] - H0.hq, topo = H0.cab[0], tam = topo - pe, e = tam / alt; let sx = 0, sz = 0, q = 0; for (let i = 0; i < nv; i++) { const y = (P[i * 3 + 1] - mn[1]) / alt; if (y > .5 && y < .62 && Math.abs(P[i * 3] - (mn[0] + mx[0]) / 2) < alt * .12) { sx += P[i * 3]; sz += P[i * 3 + 2]; q++; } } sx = q ? sx / q : (mn[0] + mx[0]) / 2; sz = q ? sz / q : (mn[2] + mx[2]) / 2; const q0 = H0.J[0]; for (let i = 0; i < nv; i++) { P[i * 3] = (P[i * 3] - sx) * e; P[i * 3 + 1] = (P[i * 3 + 1] - mn[1]) * e + pe; P[i * 3 + 2] = (P[i * 3 + 2] - sz) * e + q0[2] * .5; }
    // 3. acha a direção dos braços e dobra o esqueleto do Zé até ela
    const hp = H0.p.slice(), hn = H0.at.normal.array, si = H0.at.skinIndex.array, sw = H0.at.skinWeight.array, hnv = hp.length / 3, J_ = H0.J.map(j => new V3(...j)), Q_ = H0.R.map(r => new THREE.Quaternion(...r).normalize()), off = H0.off.map(o => o.clone());
    const mao = (A, n, s, o) => { let mxx = 0; const f = i => A[i * 3 + 1] > pe + tam * .36 && A[i * 3 + 1] < pe + tam * .88 && A[i * 3] * s > 0; for (let i = 0; i < n; i++) if (f(i)) mxx = Math.max(mxx, A[i * 3] * s); let b = -1, r = new V3(); for (let i = 0; i < n; i++) if (f(i) && A[i * 3] * s > mxx * .62) { const d = hyp(A[i * 3] - o.x, A[i * 3 + 1] - o.y); if (d > b) { b = d; r.set(A[i * 3], A[i * 3 + 1], A[i * 3 + 2]); } } return r; };
    for (const [ini, L] of [[3, [3, 4, 11, 18]], [5, [5, 6, 12, 19]]]) {
      const o = J_[ini].clone(), s = Math.sign(o.x), a = mao(hp, hnv, s, o), b = mao(P, nv, s, o), an = d => Math.atan2(d.y - o.y, (d.x - o.x) * s), da = clamp(an(b) - an(a), -1.2, 1.9) * s, k = clamp(hyp(b.x - o.x, b.y - o.y) / hyp(a.x - o.x, a.y - o.y), .75, 1.35), rz = new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), da), pos = new Set(L);
      for (let i = 0; i < hnv; i++) { let w = 0; for (let j = 0; j < 4; j++) if (pos.has(si[i * 4 + j])) w += sw[i * 4 + j] / 255; if (!w) continue; v.set(hp[i * 3], hp[i * 3 + 1], hp[i * 3 + 2]); const u = v.clone().sub(o).multiplyScalar(k).applyQuaternion(rz).add(o); v.lerp(u, w); hp[i * 3] = v.x; hp[i * 3 + 1] = v.y; hp[i * 3 + 2] = v.z; }
      for (const j of L) { J_[j].sub(o).multiplyScalar(k).applyQuaternion(rz).add(o); Q_[j].premultiply(rz); if (j !== ini) off[j].multiplyScalar(k); }
    }
    // 4. pesos dos pontos mais próximos
    const T = .04, G = new Map(), ch = (x, y, z) => (Math.floor(x / T) + 500) * 1048576 + (Math.floor(y / T) + 500) * 1024 + Math.floor(z / T) + 500; for (let i = 0; i < hnv; i++) { const k = ch(hp[i * 3], hp[i * 3 + 1], hp[i * 3 + 2]); let l = G.get(k); if (!l) G.set(k, l = []); l.push(i); }
    const SI = new Uint8Array(nv * 4), SW = new Float32Array(nv * 4), ac = new Float32Array(20); for (let i = 0; i < nv; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], M = []; let pior = 1e9; for (let r = 0; r < 14; r++) { if (M.length >= 6 && (r - 1) * T > Math.sqrt(pior)) break; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) { if (Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) !== r) continue; const l = G.get(ch(x + a * T, y + b * T, z + c * T)); if (l) for (const h of l) { const d = (hp[h * 3] - x) ** 2 + (hp[h * 3 + 1] - y) ** 2 + (hp[h * 3 + 2] - z) ** 2 + .0012 * (1 - (hn[h * 4] * N[i * 3] + hn[h * 4 + 1] * N[i * 3 + 1] + hn[h * 4 + 2] * N[i * 3 + 2]) / 127); if (M.length < 6) { M.push([d, h]); M.sort((a, b) => a[0] - b[0]); pior = M[M.length - 1][0]; } else if (d < pior) { M[5] = [d, h]; M.sort((a, b) => a[0] - b[0]); pior = M[5][0]; } } } }
      ac.fill(0); if (!M.length) ac[y > pe + tam * .85 ? 2 : 1] = 1; for (const [d, h] of M) { const w = 1 / (d + 1e-4); for (let j = 0; j < 4; j++) ac[si[h * 4 + j]] += w * sw[h * 4 + j]; } let t = 0; for (let j = 0; j < 4; j++) { let b = 0; for (let k = 1; k < 20; k++) if (ac[k] > ac[b]) b = k; SI[i * 4 + j] = b; SW[i * 4 + j] = ac[b]; t += ac[b]; ac[b] = 0; } for (let j = 0; j < 4; j++) SW[i * 4 + j] /= t || 1;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4)); g.setIndex(I); for (const x of gr) g.addGroup(...x); g.boundingSphere = new THREE.Sphere(new V3(0, .1, 0), 1.9);
    return { g, mat: mats, m: { ...H0, off, inv: J_.map((j, i) => new THREE.Matrix4().compose(j, Q_[i], new V3(1, 1, 1)).invert()) } };
  }
};

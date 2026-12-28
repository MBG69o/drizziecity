// Movimento das pessoas: passada presa ao chão, corpo com molas, queda física, esbarrões e gestos.
'use strict';
const Corpo = (() => {
  const v1 = new V3(), v2 = new V3(), v3 = new V3(), v4 = new V3(), po = new V3(), dn = new V3(0, -1, 0), EX = new V3(1, 0, 0), UP = new V3(0, 1, 0), q0 = new THREE.Quaternion(), qc = new THREE.Quaternion(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), mm = new THREE.Matrix4(), ID = new THREE.Quaternion();
  const PERNA = [[7, 8, 13, 1], [9, 10, 14, -1]], DE_PE = { normal: 1, fala: 1, danca: 1, maos: 1, acena: 1, sanfona: 1 };
  // pontos do boneco físico: ossos de quadris, ombros, cabeça, cotovelos, mãos, joelhos e tornozelos
  const OS = [7, 9, 3, 5, 2, 4, 6, 11, 12, 8, 10, 13, 14], RA = [.11, .11, .10, .10, .12, .05, .05, .05, .05, .07, .07, .06, .06], LIG = [[0, 1], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2], [4, 2], [4, 3], [2, 5], [5, 7], [3, 6], [6, 8], [0, 9], [9, 11], [1, 10], [10, 12]], MIN = [[4, 0, .93], [4, 1, .93], [2, 7, .42], [3, 8, .42], [0, 11, .45], [1, 12, .45], [9, 10, .9], [11, 12, .8], [7, 4, .35], [8, 4, .35]]; let ativos = 0;
  const novo = p => { const B = p.B, y = B[7].position.y + B[8].position.y + B[13].position.y; return { px: p.x, pz: p.z, vx: 0, vz: 0, ax: 0, az: 0, ry: p.ry, wr: 0, fase: Math.random(), an: Math.max(.05, p.hq * .95 + y), hx: Math.abs(B[7].position.x + B[8].position.x + B[13].position.x), L: B[8].position.length() + B[13].position.length(), modo: '', f: [0, 1].map(() => ({ x: p.x, z: p.z, y: 0, r: p.ry, t: -1, ox: 0, oy: 0, oz: 0, lx: 0, ly: 0, lz: 0, alt: 0, g: 0 })), inc: 0, vi: 0, lat: 0, vl: 0, ag: 0, va: 0, df: 0, vdf: 0, dl: 0, vdl: 0, olha: 0, olx: 0, gd: 0, ge: 0, gt: rnd(2, 7), gk: 0 }; };
  const mola = (o, x, v, alvo, K, D, h) => { o[v] += ((alvo - o[x]) * K - o[v] * D) * h; o[x] += o[v] * h; };
  const altChao = (x, z) => H(x, z) + alturaVia(x, z);
  const solta = B => { B[0].position.x = B[0].position.z = 0; };

  function pernas(p, M, dt, v, dir, corre, ar) {
    const B = p.B, sc = p.m.scale.x, c = Math.cos(p.ry), s = Math.sin(p.ry), esc = p.hq, E = M.L / .92, vl = v / sc, Lc = (.9 + .42 * vl) * E, duty = Math.min(.62, .92 * E / Lc), S = duty * Lc, perto = p === J.p || p.dc < 16, modo = ar ? 'ar' : v > .16 ? 'anda' : 'para', muda = modo !== M.modo; const ds = Math.sin(dir), dc = Math.cos(dir), fre = Math.max(0, dc);
    if (modo === 'anda') M.fase = (M.fase + v * dt / (Lc * sc)) % 1; let desce = 9;
    for (let i = 0; i < 2; i++) {
      const [u, l, f, lado] = PERNA[i], F = M.f[i], uu = (M.fase + i * .5) % 1; let x, y = 0, z, ph = 0, yw = 0;
      if (modo === 'anda') {
        const pousa = uu < duty; let e; if (pousa) { const t = uu / duty; e = S * (.5 - t); ph = lerp(-.30 * (1 - corre), 0, smooth(0, .16, t)) + smooth(.55, 1, t) * lerp(.5, .7, corre); if (F.no) { F.no = 0; if (p === J.p) passada(p, v); } } else { const t = (uu - duty) / (1 - duty), k = t - Math.sin(t * TAU) * .10; e = S * (k - .5); y = lerp(.055, .24, corre) * esc * Math.sin(PI * Math.pow(t, .8)); ph = lerp(lerp(.5, .7, corre), -.30 * (1 - corre), smooth(.12, .92, t)) + corre * .55 * Math.sin(PI * Math.min(1, t * 1.3)); if (!F.no) { F.no = 1; if (perto) { const w = e + S * .5 + Lc * (1 - duty) * .5 + S * .5, X = p.x + (s * dc + c * ds) * w * sc, Z = p.z + (c * dc - s * ds) * w * sc; F.al = alturaVia(X, Z); } } }
        ph *= fre; e -= corre * .06; const xb = lado * M.hx * lerp(.82, .42, corre); x = xb + ds * e; z = dc * e; F.x = p.x + (c * x + s * z) * sc; F.z = p.z + (-s * x + c * z) * sc; F.r = p.ry; F.t = -1; F.y = y;
      } else if (modo === 'ar') { const sobe = smooth(-5, 4, p.vy); x = lado * M.hx * .8; z = (i ? -.22 : .20) * lerp(.4, 1, sobe) * E; y = (i ? .16 : .34) * lerp(.35, 1, sobe) * E; ph = i ? .7 : .25; F.x = p.x; F.z = p.z; F.t = -1; F.y = .1; F.no = 1; }
      else { // parado: o pé fica onde pisou e só dá um passinho quando o corpo sai de cima dele
        const O = M.f[1 - i], hx = lado * M.hx * (p.pose === 'danca' ? 1.25 : 1.02) + (p.op.mulher ? -lado * .02 : 0), hz = lado * .025 * (M.gk % 2 ? 1 : -1), X = p.x + (c * hx + s * hz) * sc, Z = p.z + (-s * hx + c * hz) * sc, dan = p.pose === 'danca';
        if (F.t < 0 && (O.t < 0 || O.t > .7) && (hyp(F.x - X, F.z - Z) > .13 || Math.abs(angDif(F.r, p.ry)) > .45 || F.y > .03 || (dan && Math.sin(p.t * 7.6 + i * PI) > .75))) { F.t = 0; F.x0 = F.x; F.z0 = F.z; F.r0 = F.r; F.y0 = F.y || 0; } if (F.t >= 0) { F.t += dt / (dan ? .22 : .27); const t = Math.min(1, F.t), k = smooth(0, 1, t); F.x = lerp(F.x0, X, k); F.z = lerp(F.z0, Z, k); F.r = F.r0 + angDif(p.ry, F.r0) * k; y = Math.sin(PI * t) * .07 * esc + F.y0 * (1 - k); ph = Math.sin(PI * t) * .35; if (F.t >= 1) { F.t = -1; F.y = 0; if (perto) F.al = alturaVia(F.x, F.z); } }
        const X1 = (F.x - p.x) / sc, Z1 = (F.z - p.z) / sc; x = c * X1 - s * Z1; z = s * X1 + c * Z1; yw = angDif(F.r, p.ry);
      }
      // relevo e degraus debaixo de cada pé
      let g = 0; if (perto && !ar) { const wx = p.x + (c * x + s * z) * sc, wz = p.z + (-s * x + c * z) * sc; if (F.al === undefined) F.al = alturaVia(wx, wz); F.alt += (F.al - F.alt) * (1 - Math.exp(-dt * 16)); g = clamp((H(wx, wz) + F.alt - p.y) / sc, -.32, .34); } F.g += (g - F.g) * (1 - Math.exp(-dt * 22)); desce = Math.min(desce, F.g);
      const pz = ph > 0 ? .125 * esc : -.05 * esc, cp = Math.cos(ph), sp = Math.sin(ph), ay = M.an * cp + pz * sp, az = pz + M.an * sp - pz * cp; y += ay + F.g; z += az;
      if (muda && M.modo) { F.ox = F.lx - x; F.oy = F.ly - y; F.oz = F.lz - z; } const q = Math.exp(-dt * 15); F.ox *= q; F.oy *= q; F.oz *= q; x += F.ox; y += F.oy; z += F.oz; F.lx = x; F.ly = y; F.lz = z; F.ph = ph; F.yw = yw;
    }
    M.modo = modo; return { duty, desce };
  }
  function firmar(p, M) { // leva cada pé ao seu lugar
    const B = p.B; for (let i = 0; i < 2; i++) { const [u, l, f, lado] = PERNA[i], F = M.f[i], yw = F.yw + lado * .10, sy = Math.sin(yw), cy = Math.cos(yw), sp = Math.sin(F.ph), cp = Math.cos(F.ph); v1.set(F.lx, F.ly, F.lz); const q = Encaixe.membro(p, u, l, f, v1, po.set(lado * .12 + sy * .5, .1, 1), 1); Encaixe.ponta(B[f], q, dn, EX, v2.set(-sp * sy, -cp, -sp * cy), v3.set(cy, 0, -sy)); }
  }
  function mao(p, l, x, y, z, px, py, pz) { const L = l > 0 ? [3, 4, 11] : [5, 6, 12]; v1.set(x, y, z); Encaixe.membro(p, L[0], L[1], L[2], v1, po.set(px, py, pz), -1); }
  function passada(p, v) { if (v > 1) Som.passada(clamp(v / 7, .15, 1), p.y > H(p.x, p.z) + .08); if (v > 5.5 && Math.random() < .5) poeira(p.x, p.y - .2, p.z, .3); }

  function animar(p, dt) {
    const M = p.mo || (p.mo = novo(p)), B = p.B, sc = p.m.scale.x, dx = p.x - M.px, dz = p.z - M.pz, salto = hyp(dx, dz) > 2.5; M.px = p.x; M.pz = p.z; if (dt <= 0) return p.por(); p.t += dt; const t = p.t, h = Math.min(dt, .034);
    if (salto) { M.vx = M.vz = 0; M.modo = ''; for (const F of M.f) { F.x = p.x; F.z = p.z; F.r = p.ry; F.t = -1; F.y = .05; F.al = undefined; F.ox = F.oy = F.oz = 0; } }
    { const k = 1 - Math.exp(-dt * 13), a = M.vx, b = M.vz; if (!salto) { M.vx += (dx / dt - M.vx) * k; M.vz += (dz / dt - M.vz) * k; } const e = 1 - Math.exp(-dt * 9); M.ax += ((M.vx - a) / dt - M.ax) * e; M.az += ((M.vz - b) / dt - M.az) * e; M.wr += (clamp(angDif(p.ry, M.ry) / dt, -8, 8) - M.wr) * e; M.ry = p.ry; }
    const v = Math.min(9.5, hyp(M.vx, M.vz)), s = Math.sin(p.ry), c = Math.cos(p.ry), dir = v > .05 ? Math.atan2(M.vx * c - M.vz * s, M.vx * s + M.vz * c) : 0, af = M.ax * s + M.az * c, corre = smooth(2.3, 4.2, v), ar = !!p.ar && !J.paraq, P = p.pose, normal = P === 'normal';
    if (!normal) p.velha(dt, 1); p.m.position.set(p.x, p.y, p.z); p.m.rotation.set(0, p.ry, 0);
    const R = (i, x, y = 0, z = 0, k = 20) => { const r = B[i].rotation, e = 1 - Math.exp(-dt * k); r.x += (x - r.x) * e; r.y += (y - r.y) * e; r.z += (z - r.z) * e; };
    // molas do corpo: inclina ao arrancar e frear, deita na curva, agacha ao pousar, acusa golpe
    mola(M, 'inc', 'vi', clamp(af * .014, -.17, .20) + corre * .10, 90, 14, h); mola(M, 'lat', 'vl', clamp(-Math.atan(v * M.wr / 9.8) * .42, -.24, .24), 80, 14, h); mola(M, 'ag', 'va', 0, 130, 15, h); mola(M, 'df', 'vdf', 0, 110, 11, h); mola(M, 'dl', 'vdl', 0, 110, 11, h); M.ag = clamp(M.ag, -.34, .05); M.df = clamp(M.df, -.7, .7); M.dl = clamp(M.dl, -.6, .6);
    const G = pernas(p, M, dt, v, dir, corre, ar), am = M.modo === 'anda' ? smooth(.1, 1, v) : 0, fa = M.fase * TAU, md = Math.cos(fa - G.duty * PI), cs = Math.cos(fa), HQ = p.hq * .95, E = M.L / .92, lev = p.lev > 0 ? 1 - p.lev : 1, res = Math.sin(t * 1.7 + M.gt) * .5 + .5;
    { let y = HQ * lerp(.997, lerp(.968, .93, corre), am) + Math.cos(2 * (fa - G.duty * PI)) * lerp(.016, -.038, corre) * am * E + (M.ag + G.desce * .95) - Math.abs(M.df) * .03, x = md * .024 * am * (1 - corre * .6), z = 0; if (M.modo === 'para' && normal) x += Math.sin(t * .37 + M.gt) * .016; if (p.soco > 0) { const w = 1 - p.soco / .32; z = Math.sin(w * PI) * .07; y -= Math.sin(w * PI) * .035; } if (P === 'danca') { y -= .035 - Math.abs(Math.sin(t * 7.6)) * .04; x = Math.sin(t * 7.6) * .05; } if (lev < 1) y *= lerp(.42, 1, smooth(.15, .95, lev)); const k = (1 - Math.exp(-dt * 26)); B[0].position.x += (x - B[0].position.x) * k; B[0].position.y += (y - B[0].position.y) * (lev < 1 ? 1 : k); B[0].position.z += (z - B[0].position.z) * k; }
    const mira = p.mira > 0 && p.armaT, al = p.armaT === 'escopeta' || p.armaT === 'rifle'; p.coice = Math.max(0, (p.coice || 0) - dt * 7);
    // cabeça acompanha quem interessa
    { let a = p.olha || 0, b = 0; if (!mira && !p.lev) { if (p === J.p) { const q = angDif(J.cy, p.ry); a = Math.abs(q) < 2 ? clamp(q, -.95, .95) * .8 : 0; b = clamp(J.cp - .15, -.4, .45) * .5; } else if (p.dc < 40 && !p.olha) { const X = J.p.x - p.x, Z = J.p.z - p.z, D = hyp(X, Z), q = angDif(Math.atan2(X, Z), p.ry); if (D < 6.5 && D > .3 && Math.abs(q) < 1.6) a = clamp(q, -1, 1); else if (!am) a = Math.sin(t * .45 + M.gt * 3) * Math.max(0, Math.sin(t * .21 + M.gt)) * .7; } } const k = (1 - Math.exp(-dt * 6)); M.olha += (a - M.olha) * k; M.olx += (b - M.olx) * k; }
    if (normal) {
      const yp = -cs * am * lerp(.10, .17, corre), gir = p.soco > 0 ? Math.sin(clamp((1 - p.soco / .32) * 1.5, 0, 1) * PI) * (p.lado ? .55 : -.55) : 0, lv = (1 - smooth(.2, 1, lev)) * .95;
      R(0, M.inc * .55 + (ar ? .06 : 0), yp + gir * .35, md * .045 * am * (1 - corre * .4) + M.lat * .7, 24); const cx = M.inc * .7 + lv + M.df * .8 + res * .012 - M.ag * .9 + (mira ? -.02 : .015) + (p.coice || 0) * -.05, cy = -yp * 1.9 + gir * .8, cz = -md * .05 * am + M.lat * .35 + M.dl; R(15, cx * .5, cy * .45, cz * .5, 24); R(1, cx * .5, cy * .55, cz * .5, 24);
      R(2, -M.inc * .8 - lv * .5 + M.df * .5 + M.olx, M.olha - gir * .8, -M.lat * .6 - M.dl * .4, 24);
      if (mira) { const i = (p.inc || 0), q = p.coice || 0; if (al) { R(5, -.72 + i * .4 - q * .06, .10, -.16, 26); R(6, -.86 + i * .6 - q * .12, .16, 0, 26); } else { R(5, -1.5 + i - q * .28, .12, 0, 26); R(6, -.07 - q * .25, 0, 0, 26); } }
      else if (p.soco > 0) { p.soco -= dt; M.gd = 1.6; const w = 1 - clamp(p.soco / .32, 0, 1), ex = w < .22 ? -smooth(0, .22, w) * .25 : w < .5 ? lerp(-.25, 1, smooth(.22, .46, w)) : 1 - smooth(.5, 1, w), l = p.lado, faca = p.armaT === 'peixeira' && l; if (faca) { R(5, lerp(-2.7, -.75, smooth(.25, .6, w)), .15, -.1, 40); R(6, lerp(-1.3, -.2, smooth(.25, .55, w)), 0, 0, 40); } else { R(l ? 5 : 3, lerp(-.65, -1.52, ex), (l ? .22 : -.22) * ex, 0, 45); R(l ? 6 : 4, lerp(-2.0, -.08, ex), 0, 0, 45); } R(l ? 3 : 5, -.75, 0, l ? .12 : -.12, 26); R(l ? 4 : 6, -2.05, 0, 0, 26); }
      else if (ar) { const b = smooth(2, -6, p.vy); R(3, -.35 - b * .3, 0, .35 + b * .65, 12); R(4, -.75, 0, 0, 12); R(5, -.35 - b * .3, 0, -.35 - b * .65, 12); R(6, -.75, 0, 0, 12); }
      else if (M.gd > 0 && v < 3) { M.gd -= dt; const o = Math.sin(t * 7) * .05; R(3, -.72 + o, 0, .14, 12); R(4, -1.95, 0, 0, 12); R(5, -.72 - o, 0, -.14, 12); R(6, -1.95, 0, 0, 12); }
      else { M.gd = 0; const A = am * lerp(.40, .78, corre), q = Math.cos(fa - .25), ab = .09 + corre * .10 + Math.abs(M.dl) * .6 + Math.max(0, -M.ag) * 1.2, co = .16 + am * .12 + corre * 1.22; R(3, q * A - corre * .12 - M.inc * .5, -corre * .18, ab, 26); R(4, -co - Math.max(0, -q) * am * lerp(.22, .35, corre), 0, 0, 26); R(5, -q * A - corre * .12 - M.inc * .5, corre * .18, -ab, 26); R(6, -co - Math.max(0, q) * am * lerp(.22, .35, corre), 0, 0, 26); }
    }
    const kh = (1 - Math.exp(-dt * 14)); B[11].quaternion.slerp(ID, kh); B[12].quaternion.slerp(ID, kh); const cr = B[16].rotation, dr = B[17].rotation; cr.x = dr.x = cr.y = dr.y = 0; cr.z = -.10 - res * .012 + Math.max(0, -B[3].rotation.x - 1.1) * .22; dr.z = .10 + res * .012 - Math.max(0, -B[5].rotation.x - 1.1) * .22;
    firmar(p, M);
    // mãos com destino certo: apoiar a arma, pôr na cintura, coçar a cabeça
    if (normal && mira && p.dc < 45) { Encaixe.mundo(B[12], p.m, mm); v4.setFromMatrixPosition(mm); if (al) { v3.set(0, -.30, .05).applyMatrix4(mm).sub(v4); v4.add(v3); } mao(p, 1, v4.x + .035, v4.y - .03, v4.z + (al ? 0 : -.01), .7, -.8, -.1); }
    else if (normal && M.modo === 'para' && !p.soco && M.gd <= 0 && !p.armaT && p.dc < 32 && p !== J.p && lev >= 1) { if ((M.gt -= dt) < 0) { M.gk = Math.random() * 5 | 0; M.gt = rnd(4, 9); } const quer = M.gk === 1 || M.gk === 2 || (M.gk === 3 && M.gt < 5) ? 1 : 0; M.ge += clamp(quer - M.ge, -dt * 2.4, dt * 2.4); if (M.ge > .01) { const e = smooth(0, 1, M.ge), hq = B[0].position.y; if (M.gk === 3 || M.ult === 3) { M.ult = 3; gesto(p, -1, -.10 * HQ, hq + .80 * E + Math.sin(t * 11) * .012, .06, -.9, -.2, .3, e); } else { M.ult = M.gk; for (const l of M.gk === 2 ? [1, -1] : [1]) gesto(p, l, l * .185 * E, hq + .06, .055, l, .1, -.55, e); } } else M.ult = 0; }
    else M.ge = 0;
    const dd = p.soco > 0 || M.gd > 0 || corre > .5 ? 1.15 : mira ? .9 : .30; B[18].rotation.z += (-dd - B[18].rotation.z) * kh; B[19].rotation.z += ((p.armaT ? 1.25 : dd) - B[19].rotation.z) * kh;
    if (p.lev > 0) { p.lev = Math.max(0, p.lev - dt / 1.15); const e = smooth(0, .62, 1 - p.lev), S = p.lq; for (let i = 0; i < B.length; i++) B[i].quaternion.copy(qa.copy(S.q[i]).slerp(B[i].quaternion, e)); B[0].position.lerpVectors(v1.copy(S.p), v2.copy(B[0].position), smooth(0, .8, 1 - p.lev)); if (!p.lev) p.lq = null; }
    p.por();
  }
  function gesto(p, l, x, y, z, px, py, pz, e) { const L = l > 0 ? [3, 4] : [5, 6], a = qa.copy(p.B[L[0]].quaternion), b = qb.copy(p.B[L[1]].quaternion); mao(p, l, x, y, z, px, py, pz); p.B[L[0]].quaternion.slerpQuaternions(a.clone(), p.B[L[0]].quaternion.clone(), e); p.B[L[1]].quaternion.slerpQuaternions(b.clone(), p.B[L[1]].quaternion.clone(), e); }

  /* ---------- boneco físico ---------- */
  function cair(p, ix, iy, iz, tipo) { // ix,iy,iz: velocidade do golpe
    if (p.veic || !p.m.parent || p.op.umaPerna) return false; if (p.rg) { for (const a of p.rg.P) { a.vx += ix * .5; a.vy += iy * .5; a.vz += iz * .5; } p.rg.t = Math.min(p.rg.t, .5); p.rg.dorme = 0; return true; } if (ativos >= (Mundo.q ? 9 : 5) && p !== J.p) return false; const D = hyp(p.x - cam.position.x, p.z - cam.position.z); if (D > 75 && p !== J.p) return false;
    const B = p.B, sc = p.m.scale.x, M = p.mo || {}; p.m.position.set(p.x, p.y, p.z); p.m.rotation.set(0, p.ry, 0); p.m.updateMatrixWorld(true); const des = []; { const r = p.G.m.pai, z = []; for (let i = 0; i < B.length; i++) { let x = 0, y = 0, w = 0; for (let k = i; k > 0; k = r[k]) { x += B[k].position.x; y += B[k].position.y; w += B[k].position.z; } z[i] = [x, y, w]; } for (const o of OS) des.push(z[o]); des[4] = [des[4][0], des[4][1] + .13, des[4][2]]; }
    const L = (a, b) => hyp(des[a][0] - des[b][0], des[a][1] - des[b][1], des[a][2] - des[b][2]) * sc, vx = M.vx || 0, vz = M.vz || 0, P = OS.map((o, i) => { const sl = i > 4 ? .5 + hyp(ix, iz) * .28 : .25; v1.setFromMatrixPosition(B[o].matrixWorld); if (i === 4) v1.add(v2.set(0, .13, 0).applyQuaternion(B[2].getWorldQuaternion(qa)).multiplyScalar(sc)); const alto = clamp((v1.y - p.y) / (1.6 * sc), 0, 1), k = tipo === 'carro' ? lerp(1.18, .72, alto) : tipo === 'bala' ? smooth(.35, .8, alto) * 1.3 : lerp(.7, 1.1, alto); return { x: v1.x, y: v1.y, z: v1.z, vx: vx + ix * k + rnd(-sl, sl), vy: iy * (tipo === 'carro' ? lerp(.7, 1.1, alto) : 1) + rnd(-sl, sl), vz: vz + iz * k + rnd(-sl, sl), g: -1e9, r: RA[i] * sc }; });
    p.rg = { P, L: LIG.map(([a, b]) => [a, b, L(a, b), 0]).concat(MIN.map(([a, b, k]) => [a, b, (k > .5 && a !== 4 ? .16 * k * sc : L(a, b) * k), 1])), t: 0, dorme: 0, alt: alturaVia(p.x, p.z), sc }; ativos++; p.vel = 0; p.mira = 0; p.soco = 0; p.lev = 0; p.ar = false; return true;
  }
  function simula(p, dt) {
    const g = p.rg, P = g.P; g.t += dt; if (g.fim) return; for (const a of P) { a.g = H(a.x, a.z) + g.alt + a.r; if (a.y < a.g + 2) { colide(a.x, a.z, a.r, a.y - a.r); if (_co.n) { const dx = _co.x - a.x, dz = _co.z - a.z, d = hyp(dx, dz); if (d > 1e-4 && d < 1) { const nx = dx / d, nz = dz / d, vn = a.vx * nx + a.vz * nz; if (vn < 0) { a.vx -= nx * vn * 1.2; a.vz -= nz * vn * 1.2; } } if (d < 1) { a.x = _co.x; a.z = _co.z; } } } }
    for (const c of J.carros) { if (Math.abs(c.x - P[0].x) > 6 || Math.abs(c.z - P[0].z) > 6 || c.voa || (c.ar && c.y > p.y + 2)) continue; const A = c.caixa(); for (const a of P) { if (a.y > c.y + (c.d.duas ? .8 : c.d.L > 6 ? 2.3 : 1.05) + a.r) continue; const dx = a.x - A.x, dz = a.z - A.z, f = dx * A.s + dz * A.c, l = dx * A.c - dz * A.s, pf = A.hd + a.r - Math.abs(f), pl = A.hw + a.r - Math.abs(l); if (pf <= 0 || pl <= 0) continue; const topo = c.y + (c.d.L > 6 ? 2.3 : 1.05) + a.r - a.y; if (topo < .35 && topo < pf && topo < pl) { a.y += topo; if (a.vy < 0) a.vy = 0; a.vx += (c.vx - a.vx) * .1; a.vz += (c.vz - a.vz) * .1; continue; } const fr = pf < pl, sg = Math.sign(fr ? f : l) || 1, nx = (fr ? A.s : A.c) * sg, nz = (fr ? A.c : -A.s) * sg, q = fr ? pf : pl; a.x += nx * q; a.z += nz * q; const vn = (a.vx - c.vx) * nx + (a.vz - c.vz) * nz; if (vn < 0) { a.vx -= nx * vn; a.vz -= nz * vn; } } }
    const n = Math.min(5, Math.ceil(dt * 90)), h = dt / n; let mv = 0; for (let k = 0; k < n; k++) {
      for (const a of P) { a.vy -= 12.5 * h; const d = Math.exp(-h * .35); a.vx *= d; a.vy *= d; a.vz *= d; a.ox = a.x; a.oy = a.y; a.oz = a.z; a.x += a.vx * h; a.y += a.vy * h; a.z += a.vz * h; }
      for (let it = 0; it < 7; it++) { // ossos rígidos, dobras limitadas, joelho só para a frente e cotovelo só para trás
        for (const [a, b, L, mi] of g.L) { const A = P[a], C = P[b], x = C.x - A.x, y = C.y - A.y, z = C.z - A.z, d = hyp(x, y, z) || 1e-4; if (mi && d >= L) continue; const q = (d - L) / d * .5 * (mi ? .5 : 1), wa = a < 4 && b > 4 ? .7 : 1, wb = 2 - wa; A.x += x * q * wa; A.y += y * q * wa; A.z += z * q * wa; C.x -= x * q * wb; C.y -= y * q * wb; C.z -= z * q * wb; }
        if (it % 3 === 0) { const ux = P[2].x + P[3].x - P[0].x - P[1].x, uy = P[2].y + P[3].y - P[0].y - P[1].y, uz = P[2].z + P[3].z - P[0].z - P[1].z, sx = P[0].x - P[1].x, sy = P[0].y - P[1].y, sz = P[0].z - P[1].z; let nx = sy * uz - sz * uy, ny = sz * ux - sx * uz, nz = sx * uy - sy * ux; const m = hyp(nx, ny, nz) || 1; nx /= m; ny /= m; nz /= m; for (const [a, b, c, s] of [[0, 9, 11, 1], [1, 10, 12, 1], [2, 5, 7, -1], [3, 6, 8, -1]]) { const A = P[a], K = P[b], C = P[c], e = ((K.x - (A.x + C.x) / 2) * nx + (K.y - (A.y + C.y) / 2) * ny + (K.z - (A.z + C.z) / 2) * nz) * s; if (e < .01) { const q = (.01 - e) * .5 * s; K.x += nx * q; K.y += ny * q; K.z += nz * q; A.x -= nx * q * .3; C.x -= nx * q * .5; A.y -= ny * q * .3; C.y -= ny * q * .5; A.z -= nz * q * .3; C.z -= nz * q * .5; } } }
        for (const a of P) if (a.y < a.g) a.y = a.g;
      }
      mv = 0; for (const a of P) { const cai = a.vy; a.vx = clamp((a.x - a.ox) / h, -30, 30); a.vy = clamp((a.y - a.oy) / h, -30, 30); a.vz = clamp((a.z - a.oz) / h, -30, 30); if (a.y <= a.g + .004) { const f = Math.exp(-h * 8.5); a.vx *= f; a.vz *= f; if (a.vy > 0) a.vy *= .3; if (cai < -4 && !g.som) { g.som = 1; Som.fx('soco', hyp(p.x - J.p.x, p.z - J.p.z)); for (let i = 0; i < 4; i++) poeira(a.x, a.y - .2, a.z, .5); } } mv = Math.max(mv, hyp(a.vx, a.vy, a.vz)); }
    }
    g.dorme = mv < .45 ? g.dorme + dt : 0; if (g.dorme > .35 || g.t > 6) { g.fim = 1; ativos--; }
  }
  const dirL = (a, b, c, s, o) => { const x = b.x - a.x, z = b.z - a.z; return o.set(c * x - s * z, b.y - a.y, s * x + c * z).normalize(); };
  function membroR(B, i, filho, qPai, d, out) { v3.copy(filho).normalize().applyQuaternion(qPai); qa.setFromUnitVectors(v3, d); out.copy(qa).multiply(qPai); B[i].quaternion.copy(qPai).invert().multiply(out); return out; }
  const giraX = (q, up, lado) => { const x = v4.copy(lado).addScaledVector(up, -lado.dot(up)).normalize(), z = v3.crossVectors(x, up); return q.setFromRotationMatrix(mm.makeBasis(x, up, z)); };
  function vestirRag(p) { // pontos -> ossos
    const P = p.rg.P, B = p.B, sc = p.rg.sc, c = Math.cos(p.ry), s = Math.sin(p.ry), hx = (P[0].x + P[1].x) / 2, hy = (P[0].y + P[1].y) / 2, hz = (P[0].z + P[1].z) / 2, S = { x: (P[2].x + P[3].x) / 2, y: (P[2].y + P[3].y) / 2, z: (P[2].z + P[3].z) / 2 }, up = dirL({ x: hx, y: hy, z: hz }, S, c, s, new V3());
    giraX(q0, up, dirL(P[1], P[0], c, s, v1)); B[0].quaternion.copy(q0); v1.copy(B[7].position).add(B[9].position).multiplyScalar(-.5).applyQuaternion(q0); const X = hx - p.x, Z = hz - p.z; B[0].position.set((c * X - s * Z) / sc + v1.x, (hy - p.y) / sc + v1.y, (s * X + c * Z) / sc + v1.z);
    giraX(qc, up, dirL(P[3], P[2], c, s, v1)); qb.copy(q0).invert().multiply(qc); B[15].quaternion.copy(ID).slerp(qb, .5); B[1].quaternion.copy(q0).multiply(B[15].quaternion).invert().multiply(qc); B[16].quaternion.copy(ID); B[17].quaternion.copy(ID); membroR(B, 2, UP, qc, dirL(S, P[4], c, s, v2), new THREE.Quaternion());
    for (const [i, j, f, a, b, d, q] of [[3, 4, 11, 2, 5, 7, qc], [5, 6, 12, 3, 6, 8, qc], [7, 8, 13, 0, 9, 11, q0], [9, 10, 14, 1, 10, 12, q0]]) { const u = membroR(B, i, B[j].position, q, dirL(P[a], P[b], c, s, v2), new THREE.Quaternion()); membroR(B, j, B[f].position, u, dirL(P[b], P[d], c, s, v2), new THREE.Quaternion()); B[f].quaternion.copy(ID); if (f > 12) B[f].rotation.x = .45; }
  }
  function rag(p, dt) {
    const g = p.rg; if (!g.fim || !g.ok) { simula(p, dt); const P = g.P, x = (P[0].x + P[1].x) / 2, z = (P[0].z + P[1].z) / 2; if (isFinite(x + z + P[4].y)) { p.x = x; p.z = z; p.y = H(x, z) + g.alt; vestirRag(p); if (g.fim) g.ok = 1; } else { p.rg = null; if (!g.fim) ativos--; return; } }
    p.m.rotation.set(0, p.ry, 0); p.por(); if (p.morto) { p.queda = 1; return; }
    if (g.t > 1.1 && (g.fim || g.t > 3)) { // levanta do chão
      const P = g.P, ux = P[2].x + P[3].x - P[0].x - P[1].x, uz = P[2].z + P[3].z - P[0].z - P[1].z, sx = P[0].x - P[1].x, sz = P[0].z - P[1].z, ny = sz * ux - sx * uz, l = ny < 0 ? 1 : -1; if (hyp(ux, uz) > .2) p.ry = Math.atan2(ux * l, uz * l); colide(p.x, p.z, .3, p.y + .3); p.x = _co.x; p.z = _co.z; vestirRag(p); p.lq = { q: p.B.map(b => b.quaternion.clone()), p: p.B[0].position.clone() }; if (!g.fim) ativos--; p.rg = null; p.lev = 1; p.vy = 0; p.ux = p.uz = 0; const M = p.mo || (p.mo = novo(p)); M.px = p.x; M.pz = p.z; M.vx = M.vz = 0; M.modo = ''; M.ry = p.ry; M.inc = M.lat = M.ag = M.df = M.dl = 0; for (const F of M.f) { F.x = p.x; F.z = p.z; F.r = p.ry; F.t = -1; F.y = .05; F.al = undefined; F.ox = F.oy = F.oz = 0; } p.m.rotation.set(0, p.ry, 0); p.por();
    }
  }
  const larga = p => { if (p.rg && !p.rg.fim) ativos--; p.rg = null; p.lev = 0; p.lq = null; };
  return { animar, cair, rag, larga, solta, DE_PE, ativos: () => ativos };
})();

Object.assign(Pessoa.prototype, {
  velha: Pessoa.prototype.animar,
  animar(dt) {
    if (this.rg) { if (this.rg.morte && !this.morto) Corpo.larga(this); else { if (this.morto) this.rg.morte = 1; return Corpo.rag(this, dt); } }
    this.dc = this === J.p ? 0 : cam ? hyp(cam.position.x - this.x, cam.position.z - this.z) : 99; if (this.morto || this.oc || !Corpo.DE_PE[this.pose] || this.op.umaPerna || this.veic || (this.dc > [40, 75, 110][Mundo.q] && !this.lev)) { if (!this.oc && !this.veic) Corpo.solta(this.B); if (this.lev) this.lev = 0; if (this.mo) this.mo.modo = ''; return this.velha(dt); }
    // quem está longe tem os ossos refeitos em quadros alternados, mas anda e gira em todos: a diferença não aparece na tela
    const n = this.dc > 60 && dt < .02 ? 3 : this.dc > 32 && dt < .03 ? 2 : 1; this.da = (this.da || 0) + dt; if (n > 1 && (this.nq = (this.nq || this.fase * 10 | 0) + 1) % n) { this.m.rotation.y = this.ry; return this.por(); } const d = this.da; this.da = 0; Corpo.animar(this, d);
  },
  cair(x, y, z, t) { return Corpo.cair(this, x, y, z, t); },
  golpe(dx, dz, n) { // corpo acusa o golpe na direção dele
    const M = this.mo; if (!M) return; const s = Math.sin(this.ry), c = Math.cos(this.ry); M.vdf += (dx * s + dz * c) * n; M.vdl -= (dx * c - dz * s) * n; M.va -= Math.abs(n) * .10;
  },
  pousar(v) { if (this.mo) this.mo.va -= Math.min(4.2, v * .42); }
});

// pessoas ocupam espaço: abrem passagem, tropeçam em quem vem correndo
function esbarroes() {
  const G = J.gente, h = J.p, ap = J.estado === 'jogo' && !J.v && !J.cena && !h.rg && !h.morto, livre = p => !p.veic && !p.morto && !p.rg && !p.sumiu, preso = p => p.missao || p.imortal || p.pose !== 'normal' || (p.ia && p.ia.fixo);
  for (let i = 0; i < G.length; i++) {
    const p = G[i]; if (!livre(p) || p.dc > 45) continue;
    if (ap && Math.abs(h.y - p.y) < 1.4) { const dx = p.x - h.x, dz = p.z - h.z, d = hyp(dx, dz) || .01, R = .52; if (d < R) { const nx = dx / d, nz = dz / d, o = R - d, k = preso(p) ? 0 : .75; p.x += nx * o * k; p.z += nz * o * k; colide(h.x - nx * o * (1 - k), h.z - nz * o * (1 - k), .32, h.y + .35); h.x = _co.x; h.z = _co.z; const vn = (h.ux || 0) * nx + (h.uz || 0) * nz; if (vn > 3.6 && k && J.t - (p.tesb || -9) > 1.2) { p.tesb = J.t; h.ux *= .55; h.uz *= .55; h.golpe(-nx, -nz, 2.4); Som.fx('soco', 25); if (vn > 6.2 && !p.hostil && Math.random() < .5) p.cair(nx * 3.4, 1, nz * 3.4); else { p.golpe(nx, nz, 7); p.x += nx * .18; p.z += nz * .18; } if (!p.hostil && p.ia && p.ia.modo !== 'policia') falaNpc(p, pick(['Ei, olha por onde anda!', 'Calma, sem pressa!', 'Ei, presta atenção, homi!'])); } } }
    if (preso(p)) continue; for (let j = i + 1; j < G.length; j++) { const q = G[j]; if (!livre(q)) continue; const dx = q.x - p.x, dz = q.z - p.z; if (Math.abs(dx) > .5 || Math.abs(dz) > .5) continue; const d = hyp(dx, dz) || .01, o = .5 - d; if (o <= 0) continue; const f = preso(q) ? 1 : .5, nx = dx / d, nz = dz / d; p.x -= nx * o * f * .4 - nz * o * .08; p.z -= nz * o * f * .4 + nx * o * .08; if (f < 1) { q.x += nx * o * f * .4; q.z += nz * o * f * .4; } }
  }
}

// Modelo 3D procedural da moto e do piloto: quadro, tanque, motor aletado, escapamento,
// rodas raiadas/liga leve com disco de freio, garfo telescópico, farol/lanterna, retrovisores,
// e piloto articulado com capacete, jaqueta, capa de chuva e bag/baú.
import * as THREE from 'three';
import { flakeNormal, textTexture } from './textures.js';
import { lerp, clamp } from './util.js';
import { mergeVertices } from '../vendor/addons/BufferGeometryUtils.js';

const mat = (o) => new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0, ...o });

export class BikeModel {
  constructor(spec, look) {
    this.root = new THREE.Group();
    this.lean = new THREE.Group(); this.root.add(this.lean);
    this.pitch = new THREE.Group(); this.lean.add(this.pitch);
    this.spec = spec;
    this.build(spec, look);
  }
  dispose() { this.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }

  // Coordenadas da moto: z = frente, y = cima, x = esquerda do piloto (o lado direito do piloto é -x).
  // A origem fica no meio do entre-eixos, no chão.
  build(spec, look) {
    const P = this.pitch; while (P.children.length) P.remove(P.children[0]);
    const st = spec.style, L = spec.wheelbase;
    const zR = -L / 2, zF = L / 2;
    const rF = spec.wheelRadiusF || spec.wheelRadius, rR = spec.wheelRadiusR || spec.wheelRadius;
    const fl = flakeNormal();
    this.paint = new THREE.MeshPhysicalMaterial({ color: look.paint || '#b3151b', metalness: look.matte ? 0.05 : 0.45, roughness: look.matte ? 0.65 : 0.3, clearcoat: look.matte ? 0 : 1, clearcoatRoughness: 0.06, normalMap: fl, normalScale: new THREE.Vector2(0.08, 0.08) });
    const paintDS = new THREE.MeshStandardMaterial({ color: look.paint || '#b3151b', metalness: 0.3, roughness: 0.35, side: THREE.DoubleSide });
    const black = mat({ color: 0x18181a, roughness: 0.55, metalness: 0.2 }), plastic = mat({ color: 0x202022, roughness: 0.62 });
    const plasticDS = plastic.clone(); plasticDS.side = THREE.DoubleSide;
    const chrome = mat({ color: 0xe6e6e6, metalness: 1, roughness: 0.1 }), alu = mat({ color: 0xb4b7bb, metalness: 0.85, roughness: 0.32 });
    const engineM = mat({ color: 0x8e9195, metalness: 0.75, roughness: 0.42 }), engineD = mat({ color: 0x3a3c3f, metalness: 0.6, roughness: 0.5 });
    const rubber = mat({ color: 0x101010, roughness: 0.95 }), rubberDS = mat({ color: 0x111111, roughness: 0.9, side: THREE.DoubleSide }), engCover = mat({ color: 0x8e9195, metalness: 0.75, roughness: 0.42, side: THREE.DoubleSide }), seatM = mat({ color: 0x141414, roughness: 0.78 });
    const springM = mat({ color: st === 'cub' ? 0x1c1c1c : 0xc8a020, metalness: 0.6, roughness: 0.35 });
    this.headMat = mat({ color: 0xffffff, emissive: 0xfff3d6, emissiveIntensity: 0.2, roughness: 0.05, metalness: 0.2 });
    this.tailMat = mat({ color: 0x6a0000, emissive: 0xff1010, emissiveIntensity: 0.4, roughness: 0.15 });
    this.brakeMatOn = 3.0;
    const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, parent = P) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); me.castShadow = true; me.receiveShadow = true; parent.add(me); return me; };
    // tubo entre dois pontos [x,y,z]
    const tube = (a, b, rad, m, parent = P, seg = 10) => {
      const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b); const len = va.distanceTo(vb);
      const g = new THREE.CylinderGeometry(rad, rad, len, seg); const me = new THREE.Mesh(g, m);
      me.position.copy(va).add(vb).multiplyScalar(0.5); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
      me.castShadow = true; parent.add(me); return me;
    };
    // tubo curvo passando por vários pontos
    const bent = (pts, rad, m, parent = P) => {
      const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
      const me = new THREE.Mesh(new THREE.TubeGeometry(c, pts.length * 10, rad, 10, false), m); me.castShadow = true; parent.add(me); return me;
    };
    // peça de carenagem: perfil lateral (z,y) suavizado e extrudado na largura w, com bordas arredondadas
    const prof = (pts, w, m, { bevel = 0.025, x = 0, parent = P, smooth = true } = {}) => {
      const s = new THREE.Shape(); const v = pts.map((p) => new THREE.Vector2(p[0], p[1]));
      s.moveTo(v[0].x, v[0].y);
      if (smooth) s.splineThru(v.slice(1).concat([v[0].clone()])); else for (const p of v.slice(1)) s.lineTo(p.x, p.y);
      const depth = Math.max(0.002, w - 2 * bevel);
      let g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.85, bevelOffset: -bevel * 0.85, bevelSegments: 5, curveSegments: 40 });
      g.translate(0, 0, -depth / 2); g.rotateY(-Math.PI / 2);
      g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-4); g.computeVertexNormals();
      const me = new THREE.Mesh(g, m); me.position.x = x; me.castShadow = true; me.receiveShadow = true; parent.add(me); return me;
    };
    const decal = (text, w, h, opt = {}) => mat({ map: textTexture(text, { w: 512, h: 128, bg: 'rgba(0,0,0,0)', fg: opt.fg || '#f4f4f4', font: opt.font || 'italic 900 80px sans-serif' }), transparent: true, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -4, depthWrite: false });
    const sideDecal = (m, w, h, x, y, z) => { for (const sx of [-1, 1]) { const d = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); d.position.set(sx * x, y, z); d.rotation.y = sx * Math.PI / 2; P.add(d); } };

    // ---------------------------------------------------------------- rodas
    const cast = !(st === 'cub' || st === 'trail' || st === 'adventure' || (st === 'street' && spec.cc <= 130));
    const wheel = (rr, front) => {
      const g = new THREE.Group();
      const tw = st === 'cub' ? (front ? 0.062 : 0.078) : st === 'scooter' ? 0.1 : (front ? 0.085 : 0.11) * (spec.cc > 240 ? 1.2 : 1);
      const knobby = st === 'trail' || st === 'adventure';
      // pneu: perfil revolucionado (banda + flancos)
      const tp = []; const rimR = rr - tw * 1.05;
      for (let i = 0; i <= 16; i++) { const a = -Math.PI / 2 + (i / 16) * Math.PI; tp.push(new THREE.Vector2(rimR + (rr - rimR) * (0.25 + 0.75 * Math.cos(a * 0.92)), Math.sin(a) * tw * 0.55)); }
      const tg = new THREE.LatheGeometry(tp, 56); tg.rotateZ(Math.PI / 2);
      const tyre = new THREE.Mesh(tg, rubberDS); tyre.castShadow = true; g.add(tyre);
      if (knobby) { const kg = new THREE.BoxGeometry(tw * 0.5, 0.022, 0.03); for (let i = 0; i < 40; i++) for (const sx of [-1, 1]) { const k = new THREE.Mesh(kg, rubber); const a = (i / 40) * Math.PI * 2 + (sx > 0 ? 0.08 : 0); k.position.set(sx * tw * 0.22, Math.cos(a) * (rr - 0.004), Math.sin(a) * (rr - 0.004)); k.rotation.x = -a; g.add(k); } }
      // aro
      const rimM = cast ? (st === 'naked' ? black : alu) : chrome;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(rimR, rimR, tw * 0.95, 48, 1, true), rimM); rim.rotation.z = Math.PI / 2; rim.material = rimM.clone(); rim.material.side = THREE.DoubleSide; g.add(rim);
      for (const sx of [-1, 1]) { const fl2 = new THREE.Mesh(new THREE.TorusGeometry(rimR + 0.004, 0.006, 6, 48), rimM); fl2.rotation.y = Math.PI / 2; fl2.position.x = sx * tw * 0.47; g.add(fl2); }
      // cubo
      const hubW = st === 'cub' ? 0.1 : 0.12;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, hubW + 0.03, 14), alu); hub.rotation.z = Math.PI / 2; g.add(hub);
      const disc = front ? spec.brakeFront > 1700 : spec.brakeRear > 1100;
      if (!cast) {
        // raios cruzados (36)
        const nS = st === 'cub' ? 36 : 36, hr = 0.045;
        const sg = []; const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
        for (let i = 0; i < nS; i++) {
          const side = i % 2 ? 1 : -1; const a = (i / nS) * Math.PI * 2; const a0 = a + (i % 4 < 2 ? 0.55 : -0.55);
          sg.push(v3(side * hubW * 0.42, Math.cos(a0) * hr, Math.sin(a0) * hr), v3(side * 0.006, Math.cos(a) * (rimR - 0.004), Math.sin(a) * (rimR - 0.004)));
        }
        const spokes = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(sg), new THREE.LineBasicMaterial({ color: 0xc8c8c8 })); g.add(spokes);
        // flanges do cubo
        for (const sx of [-1, 1]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(hr + 0.008, hr + 0.008, 0.008, 18), alu); f.rotation.z = Math.PI / 2; f.position.x = sx * hubW * 0.42; g.add(f); }
      } else {
        // liga leve de 5 ou 6 braços (pares)
        const nA = st === 'scooter' ? 5 : 6; const am = rimM;
        for (let i = 0; i < nA; i++) {
          const a = (i / nA) * Math.PI * 2;
          for (const off of [-0.09, 0.09]) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.018, rimR - 0.04, 0.022), am); const aa = a + off * (st === 'scooter' ? 0 : 1); sp.position.set(0, Math.cos(aa) * (rimR / 2 + 0.02), Math.sin(aa) * (rimR / 2 + 0.02)); sp.rotation.x = -aa; sp.castShadow = true; g.add(sp); if (st === 'scooter') break; }
        }
        const hc = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 20), am); hc.rotation.z = Math.PI / 2; g.add(hc);
      }
      if (disc) {
        const dr = front ? (spec.cc > 240 ? 0.15 : 0.13) : 0.11;
        const dg = new THREE.RingGeometry(0.06, dr, 40); dg.rotateY(Math.PI / 2);
        const dm = mat({ color: 0xbfc2c5, metalness: 1, roughness: 0.28, side: THREE.DoubleSide });
        const dsk = new THREE.Mesh(dg, dm); dsk.position.x = front ? 0.062 : -0.07; g.add(dsk);
        for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const bo = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 6), alu); bo.rotation.z = Math.PI / 2; bo.position.set(dsk.position.x, Math.cos(a) * 0.055, Math.sin(a) * 0.055); g.add(bo); }
        g.userData.disc = { x: dsk.position.x, r: dr };
      } else {
        // tambor com espelho de freio
        const drumR = st === 'cub' ? 0.062 : 0.075;
        const dr = new THREE.Mesh(new THREE.CylinderGeometry(drumR, drumR, 0.045, 24), alu); dr.rotation.z = Math.PI / 2; dr.position.x = front ? 0.045 : -0.045; g.add(dr);
        for (let f = 0; f < 3; f++) { const rb = new THREE.Mesh(new THREE.TorusGeometry(drumR - 0.01 - f * 0.012, 0.003, 4, 24), engineD); rb.rotation.y = Math.PI / 2; rb.position.x = dr.position.x * 1.55; g.add(rb); }
      }
      return g;
    };
    this.wheelR = wheel(rR, false); this.wheelR.position.set(0, rR, zR); P.add(this.wheelR);

    // ---------------------------------------------------------------- direção
    const D = {
      cub: { headY: 0.86, rake: 0.47 }, street: { headY: 0.92, rake: 0.47 }, trail: { headY: 1.04, rake: 0.46 },
      naked: { headY: 0.94, rake: 0.43 }, adventure: { headY: 1.06, rake: 0.46 }, scooter: { headY: 0.86, rake: 0.45 },
    }[st] || { headY: 0.92, rake: 0.47 };
    const headY = D.headY, rake = D.rake;
    const headZ = zF - (headY - rF) * Math.tan(rake);
    this.steerPivot = new THREE.Group(); this.steerPivot.position.set(0, headY, headZ); this.steerPivot.rotation.x = -rake; P.add(this.steerPivot);
    this.steerInner = new THREE.Group(); this.steerPivot.add(this.steerInner);
    // grupo alinhado com a moto (desfaz a inclinação do caster) mas que gira com o guidão
    const S = new THREE.Group(); S.rotation.x = rake; this.steerInner.add(S); this.steerBody = S;
    const sP = (z, y) => [z - headZ, y - headY]; // converte coordenadas da moto -> grupo da direção
    const axZ = zF - headZ, axY = rF - headY;
    this.wheelF = wheel(rF, true); this.wheelF.position.set(0, axY, axZ); S.add(this.wheelF); this.wheelFBase = axY;
    // garfo telescópico, alinhado ao eixo de direção
    const forkX = st === 'cub' ? 0.062 : st === 'scooter' ? 0.07 : (spec.cc > 240 ? 0.1 : 0.085);
    const fA = (t) => [t * axZ, t * axY]; // ponto ao longo do garfo (0 = coluna, 1 = eixo)
    for (const sx of [-1, 1]) {
      const x = sx * forkX;
      const [z0, y0] = fA(-0.05), [z1, y1] = fA(0.55), [z2, y2] = fA(1.02);
      if (st === 'cub') {
        tube([x, y0, z0], [x, y1, z1], 0.026, black, S); tube([x, y1, z1], [x, y2, z2], 0.022, alu, S);
      } else if (st === 'scooter') {
        tube([x, y0, z0], [x, y2, z2], 0.024, alu, S);
      } else {
        tube([x, y0, z0], [x, y1, z1], st === 'naked' ? 0.022 : 0.02, chrome, S);
        if (st === 'trail' || st === 'adventure') { const [zb, yb] = fA(0.4); tube([x, yb, zb], [x, y1 + 0.02, z1 + 0.01], 0.034, rubber, S); }
        tube([x, y1, z1], [x, y2, z2], 0.03, st === 'naked' ? black : alu, S);
      }
      // pé do garfo
      add(new THREE.BoxGeometry(0.035, 0.05, 0.06), alu, x, axY + 0.01, axZ, 0, 0, 0, S);
    }
    // mesas do garfo
    add(new THREE.BoxGeometry(forkX * 2 + 0.07, 0.03, 0.08), alu, 0, 0.0, 0.0, 0, 0, 0, S);
    { const [tz, ty] = fA(0.15 / -axY); add(new THREE.BoxGeometry(forkX * 2 + 0.07, 0.03, 0.07), black, 0, ty, tz, 0, 0, 0, S); }
    // pinça de freio a disco
    if (this.wheelF.userData.disc) { const dd = this.wheelF.userData.disc; add(new THREE.BoxGeometry(0.03, 0.08, 0.06), mat({ color: 0x2b2b2b, metalness: 0.5, roughness: 0.4 }), dd.x + 0.01, axY + dd.r * 0.62, axZ - dd.r * 0.62, -0.78, 0, 0, S); }
    // para-lama dianteiro
    if (st === 'trail' || st === 'adventure') {
      // para-lama alto, preso na mesa inferior
      prof([[-0.08, -0.15], [0.1, -0.13], [0.35, -0.15], [0.45, -0.22], [0.35, -0.19], [0.1, -0.185], [-0.08, -0.19]], 0.16, st === 'adventure' ? paintDS : plasticDS, { bevel: 0.01, parent: S });
    } else {
      const fr = rF + (st === 'scooter' ? 0.05 : 0.035), fw = st === 'cub' ? 0.1 : st === 'scooter' ? 0.15 : 0.13;
      // para-lama sólido: setor de anel (perfil z,y em volta do eixo) extrudado na largura
      const arc = []; const a0 = 0.3, a1 = 2.45, n = 14;
      for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * (i / n); arc.push([axZ + Math.cos(a) * (fr + 0.014), axY + Math.sin(a) * (fr + 0.014)]); }
      for (let i = n; i >= 0; i--) { const a = a0 + (a1 - a0) * (i / n); arc.push([axZ + Math.cos(a) * fr, axY + Math.sin(a) * fr]); }
      prof(arc, fw, this.paint, { bevel: 0.006, parent: S, smooth: false });
      for (const sx of [-1, 1]) tube([sx * (fw / 2 + 0.005), axY + 0.02, axZ + 0.02], [sx * forkX, axY + fr * 0.75, axZ - 0.05], 0.006, black, S);
    }

    // ---------------------------------------------------------------- guidão, farol e painel
    const B = {
      cub: { gy: 0.2, gz: -0.07, gx: 0.32 }, street: { gy: 0.15, gz: -0.1, gx: 0.34 }, trail: { gy: 0.17, gz: -0.12, gx: 0.4 },
      naked: { gy: 0.1, gz: -0.12, gx: 0.36 }, adventure: { gy: 0.15, gz: -0.14, gx: 0.4 }, scooter: { gy: 0.2, gz: -0.12, gx: 0.34 },
    }[st] || { gy: 0.15, gz: -0.1, gx: 0.34 };
    this.grip = B;
    const barM = st === 'naked' || st === 'adventure' || st === 'trail' ? black : chrome;
    const bar = bent([[-B.gx, B.gy, B.gz], [-B.gx * 0.55, B.gy, B.gz + 0.03], [-0.07, B.gy - 0.06, 0.0], [0.07, B.gy - 0.06, 0.0], [B.gx * 0.55, B.gy, B.gz + 0.03], [B.gx, B.gy, B.gz]], 0.011, barM, S);
    void bar;
    tube([-0.03, 0.0, 0.0], [-0.03, B.gy - 0.06, 0.0], 0.012, barM, S); tube([0.03, 0.0, 0.0], [0.03, B.gy - 0.06, 0.0], 0.012, barM, S);
    for (const sx of [-1, 1]) {
      // manoplas
      const gp = add(new THREE.CylinderGeometry(0.019, 0.017, 0.12, 14), rubber, sx * (B.gx - 0.05), B.gy, B.gz, 0, 0, Math.PI / 2, S); void gp;
      add(new THREE.CylinderGeometry(0.02, 0.02, 0.012, 14), black, sx * (B.gx + 0.012), B.gy, B.gz, 0, 0, Math.PI / 2, S);
      // carcaça de comandos + manete
      add(new THREE.BoxGeometry(0.05, 0.045, 0.05), black, sx * (B.gx - 0.135), B.gy + 0.005, B.gz, 0, 0, 0, S);
      const showClutch = sx > 0 && !(st === 'cub' || st === 'scooter');
      if (sx < 0 || showClutch || st === 'scooter') bent([[sx * (B.gx - 0.14), B.gy + 0.005, B.gz + 0.03], [sx * (B.gx - 0.07), B.gy + 0.01, B.gz + 0.075], [sx * (B.gx + 0.0), B.gy + 0.0, B.gz + 0.065]], 0.0055, alu, S);
      // retrovisores
      const my = st === 'cub' ? 0.25 : B.gy;
      const mx = sx * (st === 'cub' ? 0.17 : B.gx - 0.16);
      bent([[mx, my, B.gz + 0.01], [mx + sx * 0.03, my + 0.16, B.gz - 0.0], [mx + sx * 0.07, my + 0.24, B.gz - 0.03]], 0.006, black, S);
      const mh = new THREE.Mesh(new THREE.SphereGeometry(0.06, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), black); mh.scale.set(1.25, 0.8, 0.32); mh.rotation.x = Math.PI / 2 - 0.15; mh.position.set(mx + sx * 0.085, my + 0.27, B.gz - 0.03); mh.castShadow = true; S.add(mh);
      const mg = new THREE.Mesh(new THREE.CircleGeometry(0.056, 24), chrome); mg.scale.set(1.22, 0.78, 1); mg.rotation.set(-0.15, Math.PI, 0); mg.position.set(mx + sx * 0.085, my + 0.27, B.gz - 0.032); S.add(mg);
    }
    const amber = mat({ color: 0xffa21f, emissive: 0xff7a00, emissiveIntensity: 0.12, roughness: 0.15, transparent: true, opacity: 0.95 });
    this.blinkers = [];
    const lensG = new THREE.SphereGeometry(0.032, 14, 10); lensG.scale(1.3, 0.8, 1);
    if (st === 'cub') {
      // carenagem do guidão com farol integrado (estilo "cub")
      prof([[0.1, 0.1], [0.155, 0.17], [0.14, 0.235], [0.04, 0.27], [-0.09, 0.27], [-0.13, 0.22], [-0.08, 0.13], [0.0, 0.1]], 0.3, this.paint, { bevel: 0.05, parent: S });
      prof([[-0.12, 0.205], [-0.04, 0.283], [0.08, 0.262], [0.05, 0.24], [-0.06, 0.25], [-0.1, 0.2]], 0.16, plastic, { bevel: 0.015, parent: S });
      // farol trapezoidal
      const hs = new THREE.Shape(); hs.moveTo(-0.075, -0.028); hs.lineTo(0.075, -0.028); hs.quadraticCurveTo(0.095, 0.0, 0.07, 0.03); hs.lineTo(-0.07, 0.03); hs.quadraticCurveTo(-0.095, 0.0, -0.075, -0.028);
      const hl = new THREE.Mesh(new THREE.ShapeGeometry(hs, 12), this.headMat); hl.position.set(0, 0.175, 0.168); hl.rotation.x = -0.35; S.add(hl);
      const hb = new THREE.Mesh(new THREE.ShapeGeometry(hs, 12), chrome); hb.scale.set(1.12, 1.25, 1); hb.position.set(0, 0.175, 0.166); hb.rotation.x = -0.35; S.add(hb);
      // painel
      const dial = new THREE.Mesh(new THREE.CircleGeometry(0.045, 24), mat({ map: dialTex(), roughness: 0.2 })); dial.position.set(0, 0.287, -0.02); dial.rotation.x = -Math.PI / 2 - 0.55; S.add(dial);
      for (const sx of [-1, 1]) { const bl = add(lensG, amber, sx * 0.14, 0.15, 0.1, 0, 0, 0, S); this.blinkers.push(bl); }
      // emblema
      const em = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.025), decal('MOSQUITO', 0.1, 0.025, { font: 'italic 900 70px sans-serif' })); em.position.set(0, 0.235, 0.152); em.rotation.x = -0.6; S.add(em);
    } else if (st === 'scooter') {
      prof([[0.08, 0.08], [0.14, 0.16], [0.1, 0.25], [-0.08, 0.27], [-0.14, 0.2], [-0.06, 0.08]], 0.42, this.paint, { bevel: 0.05, parent: S });
      const hl = add(new THREE.SphereGeometry(0.06, 20, 12), this.headMat, 0, 0.17, 0.13, 0, 0, 0, S); hl.scale.set(1.8, 0.55, 0.5);
      const dial = new THREE.Mesh(new THREE.CircleGeometry(0.06, 24), mat({ map: dialTex(), roughness: 0.2 })); dial.position.set(0, 0.272, -0.03); dial.rotation.x = -Math.PI / 2 - 0.5; S.add(dial);
      for (const sx of [-1, 1]) this.blinkers.push(add(lensG, amber, sx * 0.19, 0.16, 0.08, 0, 0, 0, S));
    } else {
      // farol redondo/carenado + painel
      const hy = B.gy - 0.15, hz = 0.12;
      if (st === 'naked') {
        prof([[hz - 0.14, hy - 0.08], [hz + 0.03, hy - 0.07], [hz + 0.06, hy + 0.02], [hz - 0.02, hy + 0.12], [hz - 0.14, hy + 0.08]], 0.24, this.paint, { bevel: 0.03, parent: S });
        const hl = new THREE.Mesh(new THREE.CircleGeometry(0.065, 28), this.headMat); hl.position.set(0, hy, hz + 0.062); hl.scale.set(1.3, 0.8, 1); hl.rotation.x = -0.35; S.add(hl);
      } else if (st === 'adventure' || st === 'trail') {
        prof([[hz - 0.16, hy - 0.14], [hz + 0.03, hy - 0.12], [hz + 0.05, hy + 0.0], [hz - 0.04, hy + 0.14], [hz - 0.16, hy + 0.1]], st === 'adventure' ? 0.3 : 0.22, st === 'adventure' ? this.paint : plastic, { bevel: 0.03, parent: S });
        const hl = new THREE.Mesh(new THREE.CircleGeometry(0.05, 24), this.headMat); hl.position.set(0, hy - 0.01, hz + 0.052); hl.scale.set(1.25, 1, 1); hl.rotation.x = -0.25; S.add(hl);
        if (st === 'adventure') { const ws = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), mat({ color: 0xa8bccb, transparent: true, opacity: 0.32, roughness: 0.03, metalness: 0.4, side: THREE.DoubleSide })); ws.position.set(0, hy + 0.24, hz - 0.08); ws.rotation.x = -0.45; S.add(ws); }
      } else {
        const can = add(new THREE.CylinderGeometry(0.085, 0.07, 0.11, 28), black, 0, hy, hz, Math.PI / 2, 0, 0, S); void can;
        add(new THREE.TorusGeometry(0.082, 0.008, 8, 32), chrome, 0, hy, hz + 0.056, 0, 0, 0, S);
        const hl = new THREE.Mesh(new THREE.CircleGeometry(0.078, 32), this.headMat); hl.position.set(0, hy, hz + 0.057); S.add(hl);
        for (const sx of [-1, 1]) tube([sx * 0.07, hy, hz - 0.02], [sx * 0.09, hy - 0.04, 0.0], 0.008, chrome, S);
      }
      const dial = new THREE.Mesh(new THREE.CircleGeometry(0.055, 24), mat({ map: dialTex(), roughness: 0.2 })); dial.position.set(0, B.gy + 0.02, -0.02); dial.rotation.x = -Math.PI / 2 - 0.7; S.add(dial);
      add(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 24, 1, false), black, 0, B.gy + 0.005, -0.015, -0.7, 0, 0, S);
      for (const sx of [-1, 1]) { tube([sx * 0.06, hy + 0.04, hz - 0.03], [sx * 0.16, hy + 0.04, hz - 0.05], 0.007, black, S); this.blinkers.push(add(lensG, amber, sx * 0.175, hy + 0.04, hz - 0.05, 0, 0, 0, S)); }
    }
    this.headLight = new THREE.SpotLight(0xfff2dc, 0, 60, 0.45, 0.6, 1.2);
    this.headLight.position.set(0, st === 'cub' || st === 'scooter' ? 0.17 : B.gy - 0.15, 0.2);
    this.headLight.target.position.set(0, -1.2, 14);
    S.add(this.headLight, this.headLight.target);

    // ---------------------------------------------------------------- quadro e carroceria
    let seat = { y: 0.8, z: -0.3 }, peg = { x: 0.17, y: 0.3, z: -0.1 }, rack = { y: 0.85, z: zR + 0.05 }, tail = { y: 0.8, z: zR - 0.2 };
    let pivot = [-0.12, 0.36];
    if (st === 'cub') {
      // ---- moto "cub" 110 (semiautomática), estilo das populares de entrega
      pivot = [-0.07, 0.3];
      // coluna + espinha central (tubo grosso) até a parte traseira
      bent([[0, headY + 0.02, headZ - 0.02], [0, headY - 0.18, headZ - 0.1], [0, 0.42, 0.12], [0, 0.4, -0.08], [0, 0.6, -0.3], [0, 0.66, -0.55]], 0.032, black);
      // escudo frontal (carenagem atrás do garfo)
      prof([[0.31, 0.96], [0.37, 0.82], [0.39, 0.62], [0.35, 0.47], [0.28, 0.37], [0.2, 0.33], [0.15, 0.4], [0.16, 0.6], [0.2, 0.84], [0.25, 0.96]], 0.42, this.paint, { bevel: 0.075 });
      // grade/emblema central do escudo
      const lg = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.04), decal('110', 0.1, 0.04, { font: 'italic 900 96px sans-serif' })); lg.position.set(0, 0.64, 0.415); lg.rotation.x = -0.12; P.add(lg);
      // transição do escudo para o túnel
      prof([[0.22, 0.64], [0.12, 0.5], [0.02, 0.47], [0.02, 0.36], [0.18, 0.34], [0.25, 0.42]], 0.24, this.paint, { bevel: 0.05 });
      // túnel (cobre a espinha)
      prof([[0.2, 0.47], [0.05, 0.47], [-0.14, 0.53], [-0.14, 0.4], [0.05, 0.37], [0.2, 0.36]], 0.16, plastic, { bevel: 0.03 });
      // corpo traseiro (tampas laterais + rabeta numa peça)
      prof([[-0.1, 0.42], [-0.07, 0.58], [-0.13, 0.69], [-0.4, 0.712], [-0.72, 0.72], [-0.81, 0.68], [-0.75, 0.6], [-0.5, 0.56], [-0.3, 0.49], [-0.18, 0.41]], 0.28, this.paint, { bevel: 0.045 });
      // friso/adesivo lateral
      sideDecal(decal('MOSQUITO 110i', 0.3, 0.06, { font: 'italic 900 64px sans-serif' }), 0.3, 0.06, 0.142, 0.6, -0.36);
      const stripeM = mat({ color: 0xf2f2f2, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -4 });
      sideDecal(stripeM, 0.42, 0.012, 0.142, 0.655, -0.45);
      // banco longo
      prof([[-0.06, 0.715], [-0.18, 0.772], [-0.45, 0.785], [-0.68, 0.778], [-0.75, 0.735], [-0.66, 0.705], [-0.1, 0.69]], 0.25, seatM, { bevel: 0.04 });
      // costura do banco
      bent([[0.125, 0.745, -0.12], [0.125, 0.75, -0.45], [0.125, 0.745, -0.7]], 0.0025, mat({ color: 0x3a3a3a }));
      bent([[-0.125, 0.745, -0.12], [-0.125, 0.75, -0.45], [-0.125, 0.745, -0.7]], 0.0025, mat({ color: 0x3a3a3a }));
      seat = { y: 0.785, z: -0.33 };
      // bagageiro traseiro (preto)
      const rkZ0 = -0.64, rkZ1 = -0.92, rkY = 0.765;
      for (const sx of [-1, 1]) { bent([[sx * 0.11, 0.7, -0.5], [sx * 0.12, rkY, -0.62], [sx * 0.12, rkY, rkZ1 + 0.03], [sx * 0.06, rkY, rkZ1]], 0.011, black); }
      tube([-0.06, rkY, rkZ1], [0.06, rkY, rkZ1], 0.011, black);
      for (let i = 1; i < 4; i++) tube([-0.12, rkY, rkZ0 - i * 0.07], [0.12, rkY, rkZ0 - i * 0.07], 0.007, black);
      rack = { y: rkY + 0.01, z: -0.78 };
      // lanterna e para-lama traseiro
      tail = { y: 0.665, z: -0.82 };
      prof([[-0.78, 0.69], [-0.835, 0.67], [-0.84, 0.64], [-0.79, 0.63]], 0.13, this.tailMat, { bevel: 0.012 });
      prof([[-0.76, 0.62], [-0.84, 0.6], [-0.86, 0.5], [-0.84, 0.42], [-0.8, 0.43], [-0.8, 0.58]], 0.1, plastic, { bevel: 0.01 });
      add(new THREE.PlaneGeometry(0.19, 0.165), mat({ map: plateTex(), roughness: 0.4, metalness: 0.2 }), 0, 0.5, -0.868, 0.2, Math.PI, 0);
      // para-lama interno sobre a roda traseira
      const rfg = new THREE.CylinderGeometry(rR + 0.04, rR + 0.04, 0.11, 24, 1, true, Math.PI / 2 - 0.2, 1.5); rfg.rotateZ(Math.PI / 2);
      const rfn = new THREE.Mesh(rfg, plasticDS); rfn.position.set(0, rR, zR); P.add(rfn);
      // piscas traseiros em hastes
      for (const sx of [-1, 1]) { tube([sx * 0.05, 0.62, -0.8], [sx * 0.15, 0.62, -0.82], 0.009, black); this.blinkers.push(add(lensG, amber, sx * 0.17, 0.62, -0.82)); }
      // motor horizontal com cilindro deitado
      const eng = new THREE.Group(); eng.position.z = -0.06; P.add(eng);
      prof([[0.13, 0.4], [-0.08, 0.43], [-0.15, 0.33], [-0.1, 0.17], [0.09, 0.15], [0.17, 0.25]], 0.25, engineM, { bevel: 0.03, parent: eng });
      // tampa do alternador (esquerda) e embreagem (direita)
      const lc = new THREE.LatheGeometry([new THREE.Vector2(0, 0.035), new THREE.Vector2(0.07, 0.03), new THREE.Vector2(0.09, 0.012), new THREE.Vector2(0.095, 0)], 32); lc.rotateZ(-Math.PI / 2);
      add(lc, engCover, 0.125, 0.28, -0.02, 0, 0, 0, eng);
      const rc = lc.clone(); rc.rotateZ(Math.PI); add(rc, engCover, -0.125, 0.29, 0.02, 0, 0, 0, eng);
      const cyl = new THREE.Group(); cyl.position.set(0, 0.29, 0.15); cyl.rotation.x = 1.38; eng.add(cyl);
      add(new THREE.BoxGeometry(0.11, 0.17, 0.11), engineM, 0, 0.08, 0, 0, 0, 0, cyl);
      for (let f = 0; f < 7; f++) add(new THREE.BoxGeometry(0.16, 0.007, 0.15), alu, 0, 0.02 + f * 0.021, 0, 0, 0, 0, cyl);
      prof([[0.15, -0.06], [0.2, -0.05], [0.21, 0.05], [0.15, 0.06]], 0.13, engineD, { bevel: 0.015, parent: cyl, smooth: false });
      // carburador/filtro
      add(new THREE.CylinderGeometry(0.03, 0.03, 0.08, 12), engineD, 0, 0.42, 0.1, 0.3, 0, 0, eng);
      // escapamento: sai por baixo do cilindro e corre pelo lado direito
      bent([[0, 0.25, 0.28], [-0.02, 0.16, 0.27], [-0.08, 0.13, 0.2], [-0.13, 0.15, 0.0], [-0.15, 0.22, -0.22]], 0.02, chrome);
      const mf = add(new THREE.CylinderGeometry(0.045, 0.052, 0.42, 20), chrome, -0.16, 0.265, -0.42, -Math.PI / 2 + 0.17); void mf;
      const shield = new THREE.CylinderGeometry(0.058, 0.058, 0.3, 18, 1, true, -Math.PI * 0.05, Math.PI * 0.75); shield.rotateX(-Math.PI / 2 + 0.17);
      add(shield, mat({ color: 0x1a1a1a, roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide }), -0.16, 0.265, -0.4);
      add(new THREE.CylinderGeometry(0.022, 0.03, 0.05, 14), black, -0.16, 0.3, -0.655, -Math.PI / 2 + 0.17);
      // pedaleiras do piloto (barra única) + pedal de câmbio (punta-calcanhar) + freio
      tube([-0.2, 0.25, -0.02], [0.2, 0.25, -0.02], 0.012, black);
      for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(0.02, 0.02, 0.08, 10), rubber, sx * 0.17, 0.25, -0.02, 0, 0, Math.PI / 2);
      bent([[0.15, 0.26, 0.06], [0.19, 0.24, 0.02], [0.2, 0.24, -0.12]], 0.008, black); // câmbio (esquerda)
      bent([[-0.1, 0.22, -0.02], [-0.17, 0.2, 0.09], [-0.19, 0.21, 0.12]], 0.009, black); // freio (direita)
      // pedal de partida
      bent([[-0.14, 0.3, -0.06], [-0.17, 0.35, -0.16], [-0.18, 0.37, -0.2]], 0.01, alu);
      // pedaleiras do garupa
      for (const sx of [-1, 1]) { tube([sx * 0.09, 0.3, -0.37], [sx * 0.2, 0.3, -0.38], 0.01, black); }
      peg = { x: 0.17, y: 0.27, z: -0.02 };
      // descanso central e lateral (recolhidos)
      bent([[-0.1, 0.18, -0.05], [-0.1, 0.12, -0.22], [0.1, 0.12, -0.22], [0.1, 0.18, -0.05]], 0.012, black);
      tube([0.12, 0.2, 0.0], [0.17, 0.16, -0.25], 0.011, black);
      // capa da corrente (esquerda)
      prof([[-0.03, 0.35], [-0.6, 0.31], [-0.66, 0.26], [-0.6, 0.21], [-0.03, 0.25]], 0.05, black, { bevel: 0.012, x: 0.105 });
    } else if (st === 'scooter') {
      pivot = [-0.15, 0.32];
      prof([[0.28, 0.88], [0.4, 0.75], [0.44, 0.5], [0.36, 0.3], [0.2, 0.26], [0.18, 0.45], [0.2, 0.72], [0.22, 0.88]], 0.44, this.paint, { bevel: 0.05 });
      prof([[0.22, 0.34], [-0.2, 0.34], [-0.2, 0.26], [0.22, 0.25]], 0.34, plastic, { bevel: 0.02, smooth: false });
      prof([[-0.2, 0.3], [-0.14, 0.52], [-0.28, 0.7], [-0.72, 0.74], [-0.9, 0.68], [-0.82, 0.52], [-0.5, 0.4], [-0.3, 0.3]], 0.36, this.paint, { bevel: 0.06 });
      prof([[-0.22, 0.74], [-0.36, 0.8], [-0.74, 0.81], [-0.85, 0.76], [-0.72, 0.73], [-0.25, 0.71]], 0.3, seatM, { bevel: 0.045 });
      sideDecal(decal('URBANA 150', 0.3, 0.06), 0.28, 0.055, 0.182, 0.56, -0.5);
      seat = { y: 0.81, z: -0.4 }; peg = { x: 0.12, y: 0.36, z: 0.05 };
      rack = { y: 0.8, z: -0.86 }; tail = { y: 0.68, z: -0.9 };
      prof([[-0.86, 0.71], [-0.915, 0.69], [-0.9, 0.65], [-0.84, 0.66]], 0.2, this.tailMat, { bevel: 0.012 });
      // conjunto motor/CVT (balança) do lado esquerdo
      prof([[-0.08, 0.38], [-0.6, 0.33], [-0.68, 0.25], [-0.6, 0.18], [-0.1, 0.22]], 0.08, engineM, { bevel: 0.02, x: 0.1 });
      add(new THREE.CylinderGeometry(0.05, 0.06, 0.32, 16), chrome, -0.15, 0.32, -0.55, -Math.PI / 2 + 0.2);
      add(new THREE.PlaneGeometry(0.19, 0.165), mat({ map: plateTex(), roughness: 0.4, metalness: 0.2 }), 0, 0.5, -0.9, 0.25, Math.PI, 0);
      prof([[-0.8, 0.6], [-0.9, 0.58], [-0.9, 0.42], [-0.85, 0.42]], 0.1, plastic, { bevel: 0.01 });
      for (const sx of [-1, 1]) this.blinkers.push(add(lensG, amber, sx * 0.15, 0.66, -0.86));
    } else {
      // ---- motos de quadro convencional (street/trail/naked/adventure)
      const lift = st === 'trail' ? 0.09 : st === 'adventure' ? 0.1 : st === 'naked' ? 0.02 : 0;
      const big = spec.cc > 240, tw = big ? 0.36 : st === 'trail' ? 0.26 : 0.3;
      const yy = (p) => p.map(([z, y]) => [z, y + lift]);
      pivot = [-0.14, 0.38 + lift * 0.6];
      // quadro: viga superior + berço
      bent([[0, headY, headZ - 0.03], [0, headY - 0.06, headZ - 0.2], [0, 0.82 + lift, -0.12], [0, 0.6 + lift * 0.6, pivot[0] - 0.02], [0, pivot[1], pivot[0]]], 0.03, black);
      bent([[0, headY - 0.08, headZ], [0, 0.45, headZ - 0.06], [0, 0.2 + lift * 0.5, 0.14], [0, 0.18 + lift * 0.5, -0.06], [0, pivot[1] - 0.04, pivot[0]]], 0.025, black);
      for (const sx of [-1, 1]) bent([[sx * 0.08, 0.66 + lift, -0.16], [sx * 0.09, 0.73 + lift, -0.5], [sx * 0.07, 0.78 + lift, -0.82]], 0.014, black);
      // tanque
      prof(yy([[0.32, 0.875], [0.25, 0.955], [0.06, 0.985], [-0.12, 0.95], [-0.19, 0.85], [-0.06, 0.765], [0.18, 0.775], [0.3, 0.82]]), tw, this.paint, { bevel: 0.07 });
      const brand = spec.name.split(' ')[0].toUpperCase();
      sideDecal(decal(brand, 0.2, 0.05), 0.2, 0.05, tw / 2 + 0.002, 0.88 + lift, 0.08);
      add(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 18), chrome, 0, 0.99 + lift, 0.05, 0.15, 0, 0);
      if (big || st === 'trail' || st === 'adventure') for (const sx of [-1, 1]) prof(yy([[0.3, 0.86], [0.12, 0.84], [0.02, 0.7], [0.22, 0.66], [0.34, 0.75]]), 0.04, st === 'trail' ? plastic : this.paint, { bevel: 0.012, x: sx * (tw / 2 - 0.01) });
      // banco
      const sh = st === 'trail' ? 0.02 : 0;
      prof(yy([[-0.1, 0.865 + sh], [-0.3, 0.83 + sh], [-0.62, 0.85 + sh], [-0.74, 0.83 + sh], [-0.64, 0.78], [-0.12, 0.775]]), st === 'trail' ? 0.22 : 0.27, seatM, { bevel: 0.04 });
      seat = { y: 0.84 + lift + sh, z: -0.3 };
      // tampa lateral e rabeta
      prof(yy([[-0.14, 0.775], [-0.42, 0.79], [-0.44, 0.62], [-0.2, 0.57]]), 0.25, st === 'trail' ? plastic : this.paint, { bevel: 0.025 });
      if (st === 'trail') prof(yy([[-0.15, 0.77], [-0.42, 0.78], [-0.44, 0.64], [-0.2, 0.6]]), 0.262, mat({ color: 0xf0f0f0, roughness: 0.4 }), { bevel: 0.004 });
      prof(yy([[-0.42, 0.79], [-0.66, 0.81], [-0.86, 0.845], [-0.88, 0.8], [-0.62, 0.72], [-0.44, 0.7]]), 0.2, this.paint, { bevel: 0.03 });
      rack = { y: 0.84 + lift, z: -0.72 }; tail = { y: 0.81 + lift, z: -0.89 };
      prof(yy([[-0.85, 0.835], [-0.905, 0.815], [-0.9, 0.785], [-0.86, 0.79]]), 0.14, this.tailMat, { bevel: 0.012 });
      // para-lama traseiro + placa
      prof(yy([[-0.84, 0.78], [-0.95, 0.72], [-0.97, 0.56], [-0.93, 0.56], [-0.88, 0.7]]), 0.1, plastic, { bevel: 0.01 });
      add(new THREE.PlaneGeometry(0.19, 0.165), mat({ map: plateTex(), roughness: 0.4, metalness: 0.2 }), 0, 0.64 + lift, -0.975, 0.15, Math.PI, 0);
      for (const sx of [-1, 1]) { tube([sx * 0.05, 0.76 + lift, -0.9], [sx * 0.15, 0.76 + lift, -0.92], 0.008, black); this.blinkers.push(add(lensG, amber, sx * 0.17, 0.76 + lift, -0.92)); }
      // alça do garupa
      for (const sx of [-1, 1]) bent([[sx * 0.12, 0.8 + lift, -0.5], [sx * 0.14, 0.86 + lift, -0.62], [sx * 0.12, 0.87 + lift, -0.78], [0, 0.87 + lift, -0.82]], 0.011, alu);
      // motor monocilíndrico (ou bicilíndrico) inclinado
      const eng = new THREE.Group(); eng.position.y = lift * 0.6; P.add(eng);
      prof([[0.18, 0.45], [-0.1, 0.48], [-0.17, 0.36], [-0.1, 0.2], [0.12, 0.19], [0.22, 0.3]], 0.26, engineM, { bevel: 0.03, parent: eng });
      const lc = new THREE.LatheGeometry([new THREE.Vector2(0, 0.035), new THREE.Vector2(0.075, 0.03), new THREE.Vector2(0.095, 0.012), new THREE.Vector2(0.1, 0)], 32); lc.rotateZ(-Math.PI / 2);
      add(lc, engCover, 0.13, 0.32, -0.02, 0, 0, 0, eng);
      const rc = lc.clone(); rc.rotateZ(Math.PI); add(rc, engCover, -0.13, 0.33, 0.04, 0, 0, 0, eng);
      const cylN = spec.sound.cyl;
      for (let c = 0; c < cylN; c++) {
        const cx = cylN > 1 ? (c ? 0.075 : -0.075) : 0;
        const cyl = new THREE.Group(); cyl.position.set(cx, 0.45, 0.1); cyl.rotation.x = 0.38; eng.add(cyl);
        add(new THREE.BoxGeometry(cylN > 1 ? 0.12 : 0.13, 0.2, 0.13), engineM, 0, 0.09, 0, 0, 0, 0, cyl);
        for (let f = 0; f < 8; f++) add(new THREE.BoxGeometry(cylN > 1 ? 0.14 : 0.19, 0.007, 0.18), alu, 0, 0.02 + f * 0.022, 0, 0, 0, 0, cyl);
        prof([[-0.07, 0.19], [0.07, 0.19], [0.075, 0.25], [-0.075, 0.25]], cylN > 1 ? 0.13 : 0.15, engineD, { bevel: 0.015, parent: cyl, smooth: false });
      }
      // escapamento (lado direito = -x)
      const ey = lift * 0.6;
      bent([[0, 0.52 + ey, 0.2], [-0.02, 0.42 + ey, 0.29], [-0.06, 0.24 + ey, 0.24], [-0.12, 0.2 + ey, 0.02], [-0.15, 0.27 + ey, -0.25]], 0.022, st === 'naked' || st === 'adventure' ? alu : chrome);
      const loud = look.exhaust || 0;
      const mfL = loud === 2 ? 0.3 : 0.44, mfR = loud ? 0.05 : 0.055;
      add(new THREE.CylinderGeometry(mfR * 0.85, mfR, mfL, 20), loud ? mat({ color: 0x2b2b2b, metalness: 0.9, roughness: 0.3 }) : (st === 'naked' ? alu : chrome), -0.17, 0.34 + ey + (st === 'trail' ? 0.12 : 0), -0.3 - mfL / 2, -Math.PI / 2 + (st === 'trail' ? 0.35 : 0.15));
      // pedaleiras, câmbio, freio
      peg = { x: 0.16, y: 0.33 + lift * 0.6, z: -0.12 };
      for (const sx of [-1, 1]) { add(new THREE.CylinderGeometry(0.016, 0.016, 0.1, 10), rubber, sx * 0.17, peg.y, peg.z, 0, 0, Math.PI / 2); tube([sx * 0.1, peg.y + 0.02, peg.z - 0.02], [sx * 0.12, peg.y + 0.02, peg.z + 0.0], 0.02, alu); }
      bent([[0.13, peg.y + 0.02, peg.z + 0.02], [0.18, peg.y + 0.04, peg.z + 0.12], [0.19, peg.y + 0.05, peg.z + 0.18]], 0.008, black);
      bent([[-0.13, peg.y, peg.z + 0.02], [-0.17, peg.y - 0.01, peg.z + 0.14], [-0.18, peg.y, peg.z + 0.18]], 0.008, black);
      for (const sx of [-1, 1]) tube([sx * 0.1, peg.y + 0.04, -0.4], [sx * 0.2, peg.y + 0.05, -0.42], 0.01, black);
      // descanso lateral (esquerda) + corrente (esquerda)
      tube([0.12, 0.3, -0.1], [0.18, 0.12, -0.32], 0.011, black);
      tube([0.105, rR, zR], [0.105, 0.33 + lift * 0.6, 0.0], 0.008, mat({ color: 0x3b3b3b, metalness: 0.8, roughness: 0.5 }));
      add(new THREE.CylinderGeometry(0.1, 0.1, 0.008, 30), mat({ color: 0x777, metalness: 0.9, roughness: 0.4 }), 0.105, rR, zR, 0, 0, Math.PI / 2);
      if (look.armor) { bent([[-0.2, 0.25, 0.25], [-0.22, 0.6, 0.3], [0, 0.66, 0.31], [0.22, 0.6, 0.3], [0.2, 0.25, 0.25]], 0.016, black); }
    }
    if (look.aux) { for (const sx of [-0.18, 0.18]) add(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 14), this.headMat, sx, 0.62, headZ + 0.1, Math.PI / 2); }
    if (look.armor && st === 'cub') bent([[-0.2, 0.2, 0.3], [-0.22, 0.42, 0.36], [0.22, 0.42, 0.36], [0.2, 0.2, 0.3]], 0.015, black);

    // ---------------------------------------------------------------- balança e amortecedores traseiros
    const pv = pivot; const axle = [zR, rR];
    for (const sx of [-1, 1]) {
      const x = sx * (st === 'cub' ? 0.085 : 0.095);
      if (st !== 'scooter') {
        const dz = axle[0] - pv[0], dy = axle[1] - pv[1], len = Math.hypot(dz, dy);
        add(new THREE.BoxGeometry(0.028, 0.045, len), st === 'naked' ? alu : black, x, (pv[1] + axle[1]) / 2, (pv[0] + axle[0]) / 2, Math.atan2(-dy, dz), 0, 0);
      }
      if (st === 'scooter' && sx > 0) continue;
      // amortecedor com mola
      const top = st === 'cub' ? [x * 1.15, 0.64, -0.47] : st === 'scooter' ? [-0.1, 0.6, -0.5] : [x * 1.1, 0.8 + (st === 'trail' ? 0.1 : st === 'adventure' ? 0.1 : 0), -0.5];
      const bot = st === 'scooter' ? [-0.1, 0.3, -0.58] : [x * 1.05, axle[1] + 0.05, zR + 0.08];
      tube(bot, top, 0.011, chrome);
      const sv = new THREE.Vector3(...top).sub(new THREE.Vector3(...bot)); const sl = sv.length(); sv.normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), sv);
      const nT = 9; for (let i = 0; i < nT; i++) { const t = 0.18 + (i / (nT - 1)) * 0.62; const tor = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.0055, 6, 16), springM); tor.quaternion.copy(q); tor.position.set(...bot).addScaledVector(sv, t * sl); P.add(tor); }
      add(new THREE.CylinderGeometry(0.025, 0.025, 0.06, 12), black, 0, 0, 0).position.copy(new THREE.Vector3(...top).addScaledVector(sv, -0.04));
    }

    this.seat = seat; this.peg = peg; this.rack = rack; this.tailPos = tail;
    // bagageiro + baú / bag
    this.bagGroup = new THREE.Group(); P.add(this.bagGroup);
    this.rider = new Rider(look); P.add(this.rider.root);
    this.resetRider();
    this.setBag(look.bag || 'mochila', look);
    this.tailLight = new THREE.PointLight(0xff2020, 0, 4, 2); this.tailLight.position.set(0, tail.y, tail.z - 0.08); P.add(this.tailLight);
    this.rake = rake;
  }

  // reposiciona o piloto no banco (também usado depois de uma queda)
  resetRider() {
    const r = this.rider.root;
    if (r.parent !== this.pitch) this.pitch.add(r);
    r.position.set(0, this.seat.y + 0.065 - 0.95, this.seat.z); r.rotation.set(0, 0, 0); r.quaternion.identity();
    r.userData.shifted = false;
    if (this.pitch.userData.zR !== undefined) { r.position.z -= this.pitch.userData.zR; r.userData.shifted = true; }
  }

  setBag(id, look) {
    const g = this.bagGroup; while (g.children.length) g.remove(g.children[0]);
    this.rider.setBackpack(id === 'mochila' || id === 'bag45' ? id : null, look);
    const rk = this.rack;
    if (id === 'bau' || id === 'bauterm') {
      const big = id === 'bauterm';
      const w = big ? 0.5 : 0.42, h = big ? 0.44 : 0.34, d = big ? 0.5 : 0.4;
      const m = new THREE.MeshPhysicalMaterial({ color: big ? 0xc8261e : 0x1a1a1a, roughness: 0.4, clearcoat: 0.5 });
      // caixa com cantos arredondados
      const s = new THREE.Shape(); const rr = 0.04, hw = d / 2, hh = h / 2;
      s.moveTo(-hw + rr, -hh); s.lineTo(hw - rr, -hh); s.quadraticCurveTo(hw, -hh, hw, -hh + rr); s.lineTo(hw, hh - rr); s.quadraticCurveTo(hw, hh, hw - rr, hh); s.lineTo(-hw + rr, hh); s.quadraticCurveTo(-hw, hh, -hw, hh - rr); s.lineTo(-hw, -hh + rr); s.quadraticCurveTo(-hw, -hh, -hw + rr, -hh);
      let bg = new THREE.ExtrudeGeometry(s, { depth: w - 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.018, bevelSegments: 3, curveSegments: 6 }); bg.translate(0, 0, -(w - 0.04) / 2); bg.rotateY(-Math.PI / 2);
      const box = new THREE.Mesh(bg, m); box.castShadow = true; const by = rk.y + hh + 0.01; box.position.set(0, by, rk.z); g.add(box);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(w + 0.01, 0.03, d + 0.01), new THREE.MeshStandardMaterial({ color: 0x222, roughness: 0.4 })); lid.position.set(0, by + hh - 0.05, rk.z); g.add(lid);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.36), new THREE.MeshStandardMaterial({ color: 0x111 })); plate.position.set(0, rk.y, rk.z); g.add(plate);
      for (const sx of [-1, 1]) { const lg = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.15), new THREE.MeshStandardMaterial({ map: logoTex(), roughness: 0.5 })); lg.position.set(sx * (w / 2 + 0.004), by, rk.z); lg.rotation.y = sx * Math.PI / 2; g.add(lg); }
      const rf = new THREE.Mesh(new THREE.BoxGeometry(big ? 0.3 : 0.25, 0.04, 0.01), new THREE.MeshStandardMaterial({ color: 0x990000, emissive: 0x550000 })); rf.position.set(0, by, rk.z - d / 2 - 0.022); g.add(rf);
    }
    for (const c of g.children) { c.userData.shifted = false; }
    if (this.pitch.userData.zR !== undefined) for (const c of g.children) { c.position.z -= this.pitch.userData.zR; c.userData.shifted = true; }
  }

  // atualiza a pose a partir da física
  update(b, dt, inputs, env) {
    this.root.position.copy(b.pos);
    this.root.rotation.y = b.heading;
    this.lean.rotation.z = -b.lean;
    // wheelie: gira em torno do eixo traseiro
    const zR = -this.spec.wheelbase / 2;
    this.pitch.position.set(0, 0, zR); this.pitch.rotation.x = -b.pitch;
    if (this.pitch.userData.zR === undefined) { this.pitch.userData.zR = zR; }
    for (const c of this.pitch.children) if (!c.userData.shifted) { c.position.z -= zR; c.userData.shifted = true; }
    this.wheelR.rotation.x = b.wheelRotR;
    this.wheelF.rotation.x = b.wheelRotF;
    this.steerInner.rotation.y = b.steer * (b.v < 6 ? 0.55 : 0.08) * (1 - Math.min(1, b.v / 20)) + b.steer * 0.03;
    // suspensão
    this.wheelF.position.y = this.wheelFBase - b.suspF * 0.6;
    this.pitch.position.y = b.suspR * 0.4;
    const braking = inputs.brake > 0.05;
    this.tailMat.emissiveIntensity = braking ? this.brakeMatOn : env.headlight ? 0.8 : 0.25;
    this.tailLight.intensity = braking ? 2 : env.headlight ? 0.6 : 0;
    this.headMat.emissiveIntensity = env.headlight ? 4 : 0.2;
    this.headLight.intensity = env.headlight ? 40 * (env.lightLevel || 1) : 0;
    this.headLight.distance = 45 + (env.lightLevel || 1) * 25;
    if (this.rider.root.parent !== this.pitch) return; // piloto caído
    this.rider.pose(b, dt, inputs);
    // cinemática inversa: mãos nas manoplas, pés nas pedaleiras
    this.root.updateMatrixWorld(true);
    const G = this.grip, pg = this.peg;
    for (let i = 0; i < 2; i++) {
      const sx = i ? 1 : -1;
      const grip = this.steerBody.localToWorld(new THREE.Vector3(sx * (G.gx - 0.05), G.gy, G.gz));
      this.rider.reachArm(i, grip);
      const peg = this.pitch.localToWorld(new THREE.Vector3(sx * pg.x, pg.y + 0.03, pg.z - 0.02 - zR));
      // pé esquerdo (+x) no chão quando parado
      if (i === 1 && b.footDown > 0.5) { const g = this.root.localToWorld(new THREE.Vector3(0.42, 0.05, this.seat.z + 0.25)); peg.lerp(g, (b.footDown - 0.5) * 2); }
      this.rider.reachLeg(i, peg);
    }
  }
}

let _dial;
function dialTex() {
  if (_dial) return _dial;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#0d0d0d'; x.beginPath(); x.arc(64, 64, 64, 0, 7); x.fill();
  x.strokeStyle = '#ddd'; x.lineWidth = 3;
  for (let i = 0; i <= 12; i++) { const a = Math.PI * 0.75 + (i / 12) * Math.PI * 1.5; x.beginPath(); x.moveTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50); x.lineTo(64 + Math.cos(a) * 58, 64 + Math.sin(a) * 58); x.stroke(); }
  x.strokeStyle = '#ff5a1f'; x.lineWidth = 4; x.beginPath(); x.moveTo(64, 64); x.lineTo(64 + Math.cos(2.6) * 46, 64 + Math.sin(2.6) * 46); x.stroke();
  x.fillStyle = '#9fd'; x.font = 'bold 16px sans-serif'; x.textAlign = 'center'; x.fillText('km/h', 64, 96);
  _dial = new THREE.CanvasTexture(c); _dial.colorSpace = THREE.SRGBColorSpace; return _dial;
}

// ------------------------------------------------------------------- piloto
// ---- geometrias orgânicas do piloto
// membro: superfície de revolução ao longo de -Y, articulação no centro da esfera de cima
function limbGeo(r1, r2, len, bulge = 1.08, seg = 18) {
  const p = [];
  for (let i = 8; i >= 0; i--) { const a = (i / 8) * Math.PI / 2; p.push(new THREE.Vector2(Math.max(1e-4, r2 * Math.cos(a)), -len - r2 * Math.sin(a))); }
  p.push(new THREE.Vector2(((r1 + r2) / 2) * bulge, -len * 0.55), new THREE.Vector2(r1 * bulge, -len * 0.25));
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; p.push(new THREE.Vector2(Math.max(1e-4, r1 * Math.cos(a)), r1 * Math.sin(a))); }
  return new THREE.LatheGeometry(p, seg);
}
// caixa de cantos arredondados centrada na origem
function rboxGeo(w, h, d, r) {
  const s = new THREE.Shape(), x = w / 2, y = h / 2, c = Math.min(r, x, y);
  s.moveTo(-x + c, -y); s.lineTo(x - c, -y); s.quadraticCurveTo(x, -y, x, -y + c); s.lineTo(x, y - c); s.quadraticCurveTo(x, y, x - c, y);
  s.lineTo(-x + c, y); s.quadraticCurveTo(-x, y, -x, y - c); s.lineTo(-x, -y + c); s.quadraticCurveTo(-x, -y, -x + c, -y);
  const dep = Math.max(0.002, d - 2 * c);
  const g = new THREE.ExtrudeGeometry(s, { depth: dep, bevelEnabled: true, bevelThickness: c, bevelSize: c * 0.9, bevelOffset: -c * 0.9, bevelSegments: 4, curveSegments: 6 });
  g.translate(0, 0, -dep / 2); return g;
}
// perfil lateral (z,y) suavizado e extrudado na largura w (eixo X)
function sideGeo(pts, w, bevel) {
  const s = new THREE.Shape(); const v = pts.map((p) => new THREE.Vector2(p[0], p[1]));
  s.moveTo(v[0].x, v[0].y); s.splineThru(v.slice(1).concat([v[0].clone()]));
  const dep = Math.max(0.002, w - 2 * bevel);
  let g = new THREE.ExtrudeGeometry(s, { depth: dep, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.85, bevelOffset: -bevel * 0.85, bevelSegments: 4, curveSegments: 24 });
  g.translate(0, 0, -dep / 2); g.rotateY(-Math.PI / 2);
  g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-4); g.computeVertexNormals(); return g;
}

export class Rider {
  constructor(look) {
    this.root = new THREE.Group();
    this.look = look;
    this.build(look);
  }
  build(look) {
    const R = this.root; while (R.children.length) R.remove(R.children[0]);
    const M = (o) => new THREE.MeshStandardMaterial({ roughness: 0.75, ...o });
    const skin = M({ color: 0x9a6a48, roughness: 0.6 });
    const tshirt = look.jacketId === 'camiseta';
    this.jacketM = M({ color: look.jacket || '#e6e0d0', roughness: tshirt ? 0.9 : 0.6 });
    this.pantsM = M({ color: look.pants || '#2c3d5b', roughness: 0.88 });
    this.helmetM = new THREE.MeshPhysicalMaterial({ color: look.helmetColor || '#111', roughness: 0.22, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 });
    this.visorM = new THREE.MeshPhysicalMaterial({ color: look.visor === 'espelhada' ? 0x8aa0ff : look.visor === 'fume' ? 0x0c0c0c : 0x1c2228, metalness: look.visor === 'espelhada' ? 1 : 0.3, roughness: 0.03, transparent: true, opacity: look.visor === 'cristal' ? 0.4 : 0.88, side: THREE.DoubleSide });
    const dark = M({ color: 0x151515, roughness: 0.6 });
    const gloveM = look.gloves && look.gloves !== 'nenhuma' ? M({ color: look.gloves === 'couro' ? 0x1a1a1a : 0x2a2a2a, roughness: look.gloves === 'couro' ? 0.45 : 0.85 }) : skin;
    const mesh = (g, m, parent) => { const me = new THREE.Mesh(g, m); me.castShadow = true; me.receiveShadow = true; if (parent) parent.add(me); return me; };

    // hierarquia: quadril -> tronco -> pescoço/cabeça e braços ; quadril -> pernas
    this.hips = new THREE.Group(); this.hips.position.set(0, 0.95, 0); R.add(this.hips);
    const pelvis = mesh(new THREE.SphereGeometry(0.16, 24, 16), this.pantsM, this.hips); pelvis.scale.set(1.02, 0.62, 0.8); pelvis.position.y = 0.02;
    // cinto
    const belt = mesh(new THREE.TorusGeometry(0.152, 0.014, 6, 32), dark, this.hips); belt.rotation.x = Math.PI / 2; belt.scale.set(1, 0.8, 1); belt.position.y = 0.075;

    this.torso = new THREE.Group(); this.torso.position.set(0, 0.06, 0); this.hips.add(this.torso);
    // tronco por revolução: cintura, peito e ombros
    const tp = [[0.0, -0.02], [0.148, 0.0], [0.155, 0.1], [0.172, 0.24], [0.19, 0.36], [0.192, 0.44], [0.17, 0.5], [0.12, 0.545], [0.06, 0.565], [0.0, 0.57]].map(([r, y]) => new THREE.Vector2(r, y));
    const chest = mesh(new THREE.LatheGeometry(tp, 32), this.jacketM, this.torso); chest.scale.set(1.08, 1, 0.66);
    // gola
    const collar = mesh(new THREE.TorusGeometry(0.07, 0.022, 8, 24), this.jacketM, this.torso); collar.rotation.x = Math.PI / 2; collar.position.y = 0.55; collar.scale.set(1, 0.9, 1);
    // faixas refletivas
    const refl = M({ color: 0xdfe3e6, emissive: 0x666a70, emissiveIntensity: 0.4, roughness: 0.2, metalness: 0.4 });
    this.reflMat = refl;
    if (!tshirt) for (const yy of [0.22, 0.38]) { const rr = 0.172 + (yy - 0.22) * 0.12; const band = mesh(new THREE.CylinderGeometry(rr + 0.004, rr + 0.002, 0.03, 32, 1, true), refl, this.torso); band.position.y = yy; band.scale.set(1.08, 1, 0.66); }
    // zíper / gola em V da camiseta
    if (!tshirt) { const zip = mesh(new THREE.BoxGeometry(0.01, 0.44, 0.006), dark, this.torso); zip.position.set(0, 0.3, 0.128); zip.rotation.x = -0.05; }
    else { const v = mesh(new THREE.CircleGeometry(0.045, 3), skin, this.torso); v.position.set(0, 0.52, 0.09); v.rotation.set(-0.5, 0, Math.PI); }

    this.neck = new THREE.Group(); this.neck.position.set(0, 0.56, 0); this.torso.add(this.neck);
    mesh(limbGeo(0.052, 0.055, 0.08, 1, 14), skin, this.neck).rotation.x = Math.PI; // pescoço (de baixo para cima)
    this.head = new THREE.Group(); this.head.position.set(0, 0.16, 0.02); this.neck.add(this.head);
    this._head(look, skin, dark, mesh);

    // braços (ombro -> cotovelo -> mão), comprimentos 0,30 + 0,31 (IK)
    this.arms = [];
    for (const sx of [-1, 1]) {
      const sh = new THREE.Group(); sh.position.set(sx * 0.2, 0.47, 0); this.torso.add(sh);
      const delt = mesh(new THREE.SphereGeometry(0.068, 18, 12), this.jacketM, sh); delt.scale.set(1, 0.9, 0.95);
      const sleeveM = this.jacketM;
      const up = mesh(limbGeo(0.058, 0.047, 0.3, 1.06), tshirt ? skin : sleeveM, sh);
      if (tshirt) { const sl = mesh(limbGeo(0.066, 0.06, 0.12, 1.0), sleeveM, sh); void sl; }
      const el = new THREE.Group(); el.position.y = -0.3; sh.add(el);
      const lo = mesh(limbGeo(0.046, 0.034, 0.235, 1.1), tshirt ? skin : sleeveM, el); void lo; void up;
      if (!tshirt) { const cuff = mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.03, 14), gloveM === skin ? sleeveM : gloveM, el); cuff.position.y = -0.235; }
      // mão: palma, dedos fechados (segurando a manopla) e polegar
      const hand = new THREE.Group(); hand.position.y = -0.27; el.add(hand);
      const palm = mesh(new THREE.SphereGeometry(0.04, 16, 12), gloveM, hand); palm.scale.set(0.62, 1.05, 1.0);
      for (let f = 0; f < 4; f++) { const fg = mesh(new THREE.CapsuleGeometry(0.0115, 0.035, 4, 8), gloveM, hand); fg.position.set(-sx * 0.004, -0.045 + 0.0, 0.03 - f * 0.02); fg.rotation.set(0, 0, sx * 1.1); fg.position.x = sx * 0.02; fg.position.y = -0.03 - Math.abs(f - 1.5) * 0.003; }
      const th = mesh(new THREE.CapsuleGeometry(0.012, 0.03, 4, 8), gloveM, hand); th.position.set(sx * -0.01, -0.02, 0.04); th.rotation.set(0.6, 0, sx * 0.5);
      if (gloveM !== skin) { const kn = mesh(new THREE.BoxGeometry(0.03, 0.035, 0.07), dark, hand); kn.position.set(sx * -0.022, -0.012, 0.0); }
      this.arms.push({ sh, el });
    }

    // pernas (quadril -> joelho -> pé), 0,42 + 0,44
    this.legs = [];
    const boot = look.boots || 'chinelo';
    for (const sx of [-1, 1]) {
      const hp = new THREE.Group(); hp.position.set(sx * 0.1, -0.02, 0); this.hips.add(hp);
      mesh(limbGeo(0.085, 0.06, 0.42, 1.12, 20), this.pantsM, hp);
      const kn = new THREE.Group(); kn.position.y = -0.42; hp.add(kn);
      mesh(limbGeo(0.062, 0.045, 0.39, 1.1, 18), this.pantsM, kn);
      // barra da calça
      const hem = mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.05, 16, 1, true), this.pantsM, kn); hem.position.y = -0.37; hem.material = this.pantsM.clone(); hem.material.side = THREE.DoubleSide;
      const foot = new THREE.Group(); foot.position.set(0, -0.43, 0); kn.add(foot);
      this._foot(boot, foot, skin, mesh);
      this.legs.push({ hp, kn });
    }

    // capa de chuva (poncho sobre o tronco + capuz)
    this.coat = new THREE.Group(); this.torso.add(this.coat);
    if (look.raincoat && look.raincoat !== 'nenhuma') {
      const cm = new THREE.MeshPhysicalMaterial({ color: look.raincoatColor || '#f2c812', roughness: 0.28, clearcoat: 0.8, transparent: look.raincoat === 'pvc', opacity: 0.94, side: THREE.DoubleSide });
      const cp = [[0.27, -0.12], [0.23, 0.05], [0.2, 0.25], [0.205, 0.4], [0.2, 0.47], [0.15, 0.53], [0.08, 0.56], [0.0, 0.57]].map(([r, y]) => new THREE.Vector2(r, y));
      const c1 = mesh(new THREE.LatheGeometry(cp, 32), cm, this.coat); c1.scale.set(1.1, 1, 0.72);
      const hood = mesh(new THREE.SphereGeometry(0.17, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), cm, this.coat); hood.position.set(0, 0.56, -0.07); hood.scale.set(1.0, 0.45, 0.8);
      this.coatMat = cm; this.pantsM.color.set(look.raincoatColor || '#f2c812');
      for (const a of this.arms) { for (const g of [a.sh, a.el]) g.children.forEach((c) => { if (c.material === this.jacketM) c.material = cm; }); }
      this.coat.visible = !!look.coatOn;
    }
    this.packGroup = new THREE.Group(); this.torso.add(this.packGroup);
  }

  _head(look, skin, dark, mesh) {
    const H = this.head; const hid = look.helmet || 'aberto';
    const face = () => {
      const f = mesh(new THREE.SphereGeometry(0.105, 24, 18), skin, H); f.scale.set(0.86, 1.08, 0.98);
      const nose = mesh(new THREE.ConeGeometry(0.018, 0.04, 8), skin, H); nose.position.set(0, -0.005, 0.105); nose.rotation.x = Math.PI / 2 - 0.25;
      const eyeM = new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 0.3 });
      for (const sx of [-1, 1]) {
        const e = mesh(new THREE.SphereGeometry(0.012, 10, 8), eyeM, H); e.position.set(sx * 0.035, 0.025, 0.088);
        const br = mesh(new THREE.BoxGeometry(0.035, 0.007, 0.01), eyeM, H); br.position.set(sx * 0.036, 0.048, 0.092); br.rotation.z = sx * -0.12;
        const ear = mesh(new THREE.SphereGeometry(0.022, 10, 8), skin, H); ear.scale.set(0.45, 1, 0.8); ear.position.set(sx * 0.09, 0.0, 0.0);
      }
      const mouth = mesh(new THREE.BoxGeometry(0.032, 0.005, 0.01), new THREE.MeshStandardMaterial({ color: 0x5a2f22 }), H); mouth.position.set(0, -0.05, 0.093);
    };
    if (hid === 'nenhum') {
      face();
      const hair = mesh(new THREE.SphereGeometry(0.11, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), new THREE.MeshStandardMaterial({ color: 0x15100b, roughness: 0.95 }), H); hair.position.set(0, 0.012, -0.008); hair.scale.set(0.92, 1.05, 1.02);
      return;
    }
    // casco: esfera alongada, cortada embaixo, com borda de borracha
    const open = hid === 'aberto';
    const shell = mesh(new THREE.SphereGeometry(0.152, 32, 24, 0, Math.PI * 2, 0, Math.PI * (open ? 0.62 : 0.7)), this.helmetM, H); shell.scale.set(0.93, 1.04, 1.1); shell.position.y = 0.02;
    shell.material = this.helmetM; this.helmetM.side = THREE.DoubleSide;
    const rim = mesh(new THREE.TorusGeometry(0.152 * Math.sin(Math.PI * (open ? 0.62 : 0.7)), 0.012, 8, 32), dark, H); rim.rotation.x = Math.PI / 2; rim.scale.set(0.93, 1.1, 1); rim.position.y = 0.02 + 0.152 * 1.04 * Math.cos(Math.PI * (open ? 0.62 : 0.7));
    // entradas de ar e friso
    const vent = mesh(new THREE.BoxGeometry(0.05, 0.012, 0.03), dark, H); vent.position.set(0, 0.17, 0.06); vent.rotation.x = -0.5;
    if (open) {
      face();
      // abertura do rosto: recorte escuro em volta + pala curta
      const peak = mesh(new THREE.SphereGeometry(0.16, 24, 6, Math.PI / 2 - 0.7, 1.4, Math.PI * 0.38, Math.PI * 0.08), this.helmetM, H); peak.scale.set(0.95, 1, 1.15); peak.position.y = 0.02;
      for (const sx of [-1, 1]) { const strap = mesh(new THREE.BoxGeometry(0.008, 0.11, 0.015), dark, H); strap.position.set(sx * 0.085, -0.08, 0.02); strap.rotation.z = sx * 0.1; }
      return;
    }
    // fechado: queixeira contínua + viseira curva
    const chin = mesh(new THREE.SphereGeometry(0.153, 28, 10, Math.PI / 2 - 1.2, 2.4, Math.PI * 0.58, Math.PI * 0.2), this.helmetM, H); chin.scale.set(0.93, 1.04, 1.12); chin.position.y = 0.02;
    const chinLow = mesh(new THREE.TorusGeometry(0.1, 0.03, 8, 20, Math.PI * 0.9), this.helmetM, H); chinLow.rotation.set(Math.PI / 2 + 0.2, 0, Math.PI * 0.05); chinLow.position.set(0, -0.1, 0.02);
    const visor = mesh(new THREE.SphereGeometry(0.158, 28, 12, Math.PI / 2 - 1.0, 2.0, Math.PI * 0.36, Math.PI * 0.21), this.visorM, H); visor.scale.set(0.95, 1.05, 1.13); visor.position.y = 0.02;
    const vmech = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 12), dark, H); vmech.rotation.z = Math.PI / 2; vmech.position.set(0, 0.02, 0.0); vmech.scale.set(1, 1, 1); vmech.visible = false;
    for (const sx of [-1, 1]) { const piv = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.01, 14), dark, H); piv.rotation.z = Math.PI / 2; piv.position.set(sx * 0.142, 0.03, 0.03); }
    if (hid === 'sport') { const sp = mesh(rboxGeo(0.12, 0.025, 0.08, 0.01), this.helmetM, H); sp.position.set(0, 0.13, -0.16); sp.rotation.x = 0.5; }
    if (hid === 'modular') { const sl = mesh(new THREE.BoxGeometry(0.02, 0.02, 0.1), dark, H); sl.position.set(0, -0.06, 0.15); }
    // listra decorativa
    const st = mesh(new THREE.SphereGeometry(0.1535, 8, 16, Math.PI / 2 - 0.06, 0.12, 0.08, 0.95), new THREE.MeshPhysicalMaterial({ color: 0xe8e8e8, roughness: 0.25, clearcoat: 1 }), H); st.scale.set(0.93, 1.04, 1.1); st.position.y = 0.02;
  }

  _foot(kind, foot, skin, mesh) {
    // perfil lateral do calçado (z = frente, y = cima), tornozelo na origem
    if (kind === 'chinelo') {
      const f = mesh(sideGeo([[-0.055, -0.045], [0.0, -0.03], [0.09, -0.045], [0.16, -0.06], [0.17, -0.075], [0.0, -0.08], [-0.06, -0.075]], 0.085, 0.015), skin, foot);
      void f;
      const sole = mesh(sideGeo([[-0.07, -0.078], [0.18, -0.078], [0.18, -0.098], [-0.07, -0.098]], 0.1, 0.008), new THREE.MeshStandardMaterial({ color: 0x2266aa, roughness: 0.8 }), foot); void sole;
      const strap = mesh(new THREE.TorusGeometry(0.04, 0.006, 6, 16, Math.PI), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6 }), foot); strap.position.set(0, -0.07, 0.07); strap.rotation.set(0, 0, 0);
      return;
    }
    const tall = kind === 'bota';
    const shoeM = new THREE.MeshStandardMaterial({ color: tall ? 0x1a1410 : 0xeeeeee, roughness: tall ? 0.5 : 0.7 });
    const pts = tall ? [[-0.06, 0.12], [0.03, 0.12], [0.06, 0.0], [0.15, -0.04], [0.19, -0.075], [0.18, -0.095], [-0.07, -0.095], [-0.075, -0.03]]
      : [[-0.06, 0.0], [0.02, 0.01], [0.07, -0.02], [0.16, -0.045], [0.19, -0.075], [0.18, -0.095], [-0.07, -0.095], [-0.075, -0.04]];
    mesh(sideGeo(pts, 0.1, 0.02), shoeM, foot);
    const soleM = new THREE.MeshStandardMaterial({ color: tall ? 0x0d0d0d : 0x3a3a3a, roughness: 0.9 });
    mesh(sideGeo([[-0.075, -0.088], [0.19, -0.088], [0.2, -0.105], [-0.075, -0.108]], 0.105, 0.008), soleM, foot);
    if (!tall) { const lace = mesh(new THREE.BoxGeometry(0.04, 0.005, 0.07), new THREE.MeshStandardMaterial({ color: 0x222 }), foot); lace.position.set(0, -0.012, 0.06); lace.rotation.x = 0.35; }
  }

  setBackpack(id, look) {
    const g = this.packGroup; while (g.children.length) g.remove(g.children[0]);
    if (!id) return;
    const big = id === 'bag45';
    const w = big ? 0.42 : 0.34, h = big ? 0.44 : 0.38, d = big ? 0.4 : 0.22;
    const m = new THREE.MeshStandardMaterial({ color: big ? 0xd62c1f : 0xe0482a, roughness: 0.7 });
    const box = new THREE.Mesh(rboxGeo(w, h, d, 0.045), m); box.castShadow = true;
    const bz = -0.13 - d / 2; box.position.set(0, 0.3, bz); g.add(box);
    // tampa com zíper e alça
    const zip = new THREE.Mesh(new THREE.TorusGeometry(w * 0.42, 0.006, 4, 30, Math.PI), new THREE.MeshStandardMaterial({ color: 0x222 })); zip.position.set(0, 0.3 + h / 2 - 0.01, bz); zip.rotation.x = Math.PI / 2; zip.scale.set(1, d / w * 1.1, 1); g.add(zip);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 6, 14, Math.PI), new THREE.MeshStandardMaterial({ color: 0x1a1a1a })); handle.position.set(0, 0.3 + h / 2 + 0.002, bz); g.add(handle);
    const logoM = new THREE.MeshStandardMaterial({ map: logoTex(), roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 });
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.82, w * 0.41), logoM); logo.position.set(0, 0.3, bz - d / 2 - 0.002); logo.rotation.y = Math.PI; g.add(logo);
    for (const sx of [-1, 1]) {
      const l2 = new THREE.Mesh(new THREE.PlaneGeometry(d * 0.8, d * 0.4), logoM); l2.position.set(sx * (w / 2 + 0.002), 0.3, bz); l2.rotation.y = sx * Math.PI / 2; g.add(l2);
      // alças passando pelos ombros
      const c = new THREE.CatmullRomCurve3([new THREE.Vector3(sx * 0.1, 0.48, -0.13), new THREE.Vector3(sx * 0.11, 0.55, -0.02), new THREE.Vector3(sx * 0.12, 0.5, 0.11), new THREE.Vector3(sx * 0.13, 0.3, 0.13), new THREE.Vector3(sx * 0.12, 0.12, 0.11)]);
      const st = new THREE.Mesh(new THREE.TubeGeometry(c, 20, 0.014, 6, false), new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.8 })); st.scale.set(1, 1, 1); g.add(st);
    }
    const strip = new THREE.Mesh(rboxGeo(w + 0.006, 0.035, d + 0.006, 0.012), new THREE.MeshStandardMaterial({ color: 0xdddddd, emissive: 0x555555, roughness: 0.3 }));
    strip.position.set(0, 0.36, bz); g.add(strip);
    void look;
  }

  // IK de 2 ossos genérico: grupo 'a' (ombro/quadril) aponta -Y, 'b' (cotovelo/joelho) idem
  _ik(a, bj, l1, l2, targetW, hint) {
    const parent = a.parent; parent.updateMatrixWorld(true);
    const T = parent.worldToLocal(targetW.clone());
    const S = a.position.clone(); const D = T.clone().sub(S); let d = D.length();
    d = Math.min(d, (l1 + l2) * 0.999); D.normalize();
    const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), A = Math.acos(cosA);
    const axis = new THREE.Vector3().crossVectors(D, hint).normalize();
    const u1 = D.clone().applyAxisAngle(axis, A), u2 = D.clone().applyAxisAngle(axis, -A);
    const u = u1.dot(hint) > u2.dot(hint) ? u1 : u2;
    a.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), u);
    const E = S.clone().addScaledVector(u, l1);
    const f = S.clone().addScaledVector(D, d).sub(E).normalize();
    const fl = f.applyQuaternion(a.quaternion.clone().invert());
    bj.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), fl);
  }
  reachArm(i, gripW) { const a = this.arms[i]; this._ik(a.sh, a.el, 0.3, 0.31, gripW, new THREE.Vector3(i ? 1 : -1, -0.6, -0.4).normalize()); }
  reachLeg(i, pegW) { const l = this.legs[i]; this._ik(l.hp, l.kn, 0.42, 0.44, pegW, new THREE.Vector3((i ? 1 : -1) * 0.4, 0.2, 1).normalize()); }
  pose(b, dt, inp) {
    // inclinação do corpo para dentro da curva e agachar com velocidade
    const speedF = clamp(b.v / 30, 0, 1);
    this.torso.rotation.x = lerp(0.12, 0.5, speedF) + (inp.brake > 0.3 ? -0.1 : 0) + b.accel.x * -0.01;
    this.hips.rotation.z = -b.lean * 0.35; this.torso.rotation.z = -b.lean * 0.15;
    this.head.rotation.z = b.lean * 0.4; this.head.rotation.x = -this.torso.rotation.x * 0.7;
    this.hips.position.x = -Math.sin(b.lean) * 0.08;
    // braços até o guidão
    for (let i = 0; i < 2; i++) {
      const a = this.arms[i]; const sx = i ? 1 : -1;
      a.sh.rotation.x = -1.05 - speedF * 0.2; a.sh.rotation.z = sx * 0.25;
      a.el.rotation.x = -0.55 + speedF * 0.15 + (i === 0 ? 0 : 0);
      a.sh.rotation.y = -b.steer * sx * 0.05;
    }
    // pernas: nas pedaleiras ou pé no chão
    const fd = b.footDown;
    for (let i = 0; i < 2; i++) {
      const l = this.legs[i];
      const down = i === 1 ? fd : fd * 0.4;
      l.hp.rotation.x = lerp(-1.25, -0.35, down); l.hp.rotation.z = (i ? 1 : -1) * lerp(0.12, 0.32, down);
      l.kn.rotation.x = lerp(1.75, 0.35, down);
    }
  }
}

let _plate, _logo;
function plateTex() {
  if (_plate) return _plate;
  const c = document.createElement('canvas'); c.width = 256; c.height = 192; const x = c.getContext('2d');
  x.fillStyle = '#f5f5f2'; x.fillRect(0, 0, 256, 192); x.fillStyle = '#1b3f95'; x.fillRect(0, 0, 256, 44);
  x.fillStyle = '#fff'; x.font = 'bold 26px sans-serif'; x.textAlign = 'center'; x.fillText('BRASIL', 128, 32);
  x.fillStyle = '#111'; x.font = 'bold 64px monospace'; x.fillText('CNP', 128, 108); x.fillText('1A23', 128, 172);
  x.strokeStyle = '#111'; x.lineWidth = 6; x.strokeRect(3, 3, 250, 186);
  _plate = new THREE.CanvasTexture(c); _plate.colorSpace = THREE.SRGBColorSpace; return _plate;
}
function logoTex() {
  if (_logo) return _logo;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#d6261b'; x.fillRect(0, 0, 256, 128);
  x.fillStyle = '#ffd23a'; x.beginPath(); x.arc(52, 64, 38, 0, 7); x.fill(); x.fillStyle = '#d6261b'; x.font = 'bold 44px sans-serif'; x.textAlign = 'center'; x.fillText('R', 52, 80);
  x.fillStyle = '#fff'; x.font = 'italic 900 40px sans-serif'; x.textAlign = 'left'; x.fillText('Rango', 100, 60); x.fillText('Já!', 100, 104);
  _logo = new THREE.CanvasTexture(c); _logo.colorSpace = THREE.SRGBColorSpace; return _logo;
}

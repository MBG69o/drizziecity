// Núcleo: utilidades, construtor de geometria, texturas, entrada e áudio.
'use strict';
const V3 = THREE.Vector3, PI = Math.PI, TAU = PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const hyp = Math.hypot, rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
const angDif = (a, b) => { let d = (a - b) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; };
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
function semente(s) { s = (s * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const hash2 = (x, z) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function ruido(x, z) { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(hash2(i, j), hash2(i + 1, j), u), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), u), v); }
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const _corCache = {};
function cor(c) { return _corCache[c] || (_corCache[c] = new THREE.Color(c)); }

/* ---------- atlas de materiais (4x4) ---------- */
const REG = { liso: 0, reboco: 1, telha: 2, porta: 3, janela: 4, rolo: 5, cobogo: 6, tijolo: 7, concreto: 8, azulejo: 9, vidro: 10, casca: 11, folha: 12, palha: 13, pedra: 14, grade: 15 };
function fazerAtlas() {
  const S = 1024, T = 256, mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
  const c = mk(), e = mk(), x = c.getContext('2d'), y = e.getContext('2d'), R = semente(7);
  y.fillStyle = '#000'; y.fillRect(0, 0, S, S); x.fillStyle = '#fff'; x.fillRect(0, 0, S, S);
  const no = (n, f, k = x) => { k.save(); k.translate((n % 4) * T, (n >> 2) * T); k.beginPath(); k.rect(0, 0, T, T); k.clip(); f(k); k.restore(); };
  const sujo = (k, n, a, d = 0) => { for (let i = 0; i < n; i++) { const v = R() < .6 ? 0 : 255; k.fillStyle = `rgba(${v},${v},${v},${R() * a})`; const s = 1 + R() * (d || 4); k.fillRect(R() * T, R() * T, s, s); } };
  no(REG.reboco, k => { k.fillStyle = '#f4f4f4'; k.fillRect(0, 0, T, T); sujo(k, 1500, .06, 6); const g = k.createLinearGradient(0, 150, 0, T); g.addColorStop(0, 'rgba(120,80,40,0)'); g.addColorStop(1, 'rgba(110,70,35,.35)'); k.fillStyle = g; k.fillRect(0, 0, T, T); for (let i = 0; i < 14; i++) { k.fillStyle = 'rgba(60,45,30,.06)'; k.fillRect(R() * T, 0, 2 + R() * 9, 40 + R() * 120); } });
  no(REG.telha, k => { k.fillStyle = '#c9744a'; k.fillRect(0, 0, T, T); for (let i = 0; i < 16; i++) for (let j = 0; j < 12; j++) { const v = .75 + R() * .4, X = i * 16, Y = j * 21.4; const g = k.createLinearGradient(X, 0, X + 16, 0); g.addColorStop(0, `rgb(${92 * v},${44 * v},${26 * v})`); g.addColorStop(.5, `rgb(${215 * v},${122 * v},${80 * v})`); g.addColorStop(1, `rgb(${110 * v},${52 * v},${32 * v})`); k.fillStyle = g; k.fillRect(X, Y, 16, 21.4); k.fillStyle = 'rgba(40,15,5,.5)'; k.fillRect(X, Y + 19, 16, 2.4); } });
  no(REG.porta, k => { k.fillStyle = '#e8e8e8'; k.fillRect(0, 0, T, T); k.strokeStyle = 'rgba(0,0,0,.45)'; k.lineWidth = 6; k.strokeRect(5, 3, 246, 250); k.beginPath(); k.moveTo(128, 0); k.lineTo(128, T); k.stroke(); k.lineWidth = 4; for (const a of [20, 146]) for (const b of [18, 100, 182]) { k.strokeRect(a, b, 90, 62); k.fillStyle = 'rgba(0,0,0,.09)'; k.fillRect(a + 8, b + 8, 74, 46); } k.fillStyle = '#d9b23c'; k.beginPath(); k.arc(142, 140, 7, 0, 7); k.fill(); });
  const jan = (k, em) => { k.fillStyle = em ? '#000' : '#eee'; k.fillRect(0, 0, T, T); if (!em) { for (const a of [10, 132]) { k.fillStyle = '#ddd'; k.fillRect(a, 10, 114, 236); k.fillStyle = 'rgba(0,0,0,.33)'; for (let j = 0; j < 14; j++) k.fillRect(a + 8, 122 + j * 8.6, 98, 4); } } k.fillStyle = em ? '#ffb45c' : '#39464f'; for (const a of [20, 142]) k.fillRect(a, 20, 94, 90); if (!em) { k.fillStyle = 'rgba(190,220,235,.35)'; for (const a of [20, 142]) { k.beginPath(); k.moveTo(a, 90); k.lineTo(a + 60, 20); k.lineTo(a + 84, 20); k.lineTo(a, 110); k.fill(); } } };
  no(REG.janela, k => jan(k, 0)); no(REG.janela, k => jan(k, 1), y);
  no(REG.rolo, k => { k.fillStyle = '#ccc'; k.fillRect(0, 0, T, T); for (let j = 0; j < 22; j++) { const g = k.createLinearGradient(0, j * 11.6, 0, j * 11.6 + 11.6); g.addColorStop(0, '#f4f4f4'); g.addColorStop(1, '#8a8a8a'); k.fillStyle = g; k.fillRect(0, j * 11.6, T, 11.6); } });
  no(REG.cobogo, k => { k.fillStyle = '#eee'; k.fillRect(0, 0, T, T); k.fillStyle = '#4a4036'; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { k.beginPath(); k.arc(i * 32 + 16, j * 32 + 16, 11, 0, 7); k.fill(); } });
  no(REG.tijolo, k => { k.fillStyle = '#b9a48d'; k.fillRect(0, 0, T, T); for (let j = 0; j < 16; j++) for (let i = -1; i < 8; i++) { const v = .8 + R() * .35; k.fillStyle = `rgb(${196 * v},${98 * v},${60 * v})`; k.fillRect(i * 32 + (j % 2) * 16 + 1.5, j * 16 + 1.5, 29, 13); } });
  no(REG.concreto, k => { k.fillStyle = '#c9c6bf'; k.fillRect(0, 0, T, T); sujo(k, 2600, .1, 5); k.strokeStyle = 'rgba(0,0,0,.18)'; k.lineWidth = 2; k.strokeRect(0, 0, T, T); });
  no(REG.azulejo, k => { k.fillStyle = '#f6f6f6'; k.fillRect(0, 0, T, T); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { k.strokeStyle = 'rgba(0,0,0,.25)'; k.strokeRect(i * 32, j * 32, 32, 32); k.fillStyle = 'rgba(30,70,140,.45)'; k.beginPath(); k.moveTo(i * 32 + 16, j * 32 + 3); k.lineTo(i * 32 + 29, j * 32 + 16); k.lineTo(i * 32 + 16, j * 32 + 29); k.lineTo(i * 32 + 3, j * 32 + 16); k.fill(); } });
  no(REG.vidro, k => { const g = k.createLinearGradient(0, 0, T, T); g.addColorStop(0, '#9fc3d4'); g.addColorStop(.5, '#38515f'); g.addColorStop(1, '#1f2f38'); k.fillStyle = g; k.fillRect(0, 0, T, T); k.strokeStyle = '#ddd'; k.lineWidth = 6; for (let i = 0; i <= 4; i++) { k.beginPath(); k.moveTo(i * 64, 0); k.lineTo(i * 64, T); k.stroke(); } k.beginPath(); k.moveTo(0, 90); k.lineTo(T, 90); k.stroke(); });
  no(REG.vidro, k => { for (let i = 0; i < 4; i++) { k.fillStyle = i % 3 ? '#e8c98c' : '#8fb0c4'; k.fillRect(i * 64 + 5, 5, 54, 246); } }, y);
  no(REG.casca, k => { k.fillStyle = '#ddd'; k.fillRect(0, 0, T, T); for (let i = 0; i < 90; i++) { k.fillStyle = `rgba(0,0,0,${R() * .3})`; k.fillRect(R() * T, R() * T, 2 + R() * 4, 30 + R() * 90); } });
  no(REG.folha, k => { k.fillStyle = '#d4d4d4'; k.fillRect(0, 0, T, T); for (let i = 0; i < 1500; i++) { const v = 140 + R() * 115 | 0; k.fillStyle = `rgb(${v},${v},${v})`; k.beginPath(); k.ellipse(R() * T, R() * T, 3 + R() * 6, 2 + R() * 3, R() * 3, 0, 7); k.fill(); } });
  no(REG.palha, k => { k.fillStyle = '#d8d0b8'; k.fillRect(0, 0, T, T); for (let i = 0; i < 900; i++) { k.strokeStyle = `rgba(${R() < .5 ? 40 : 255},${R() < .5 ? 40 : 240},30,.18)`; k.beginPath(); const a = R() * T, b = R() * T; k.moveTo(a, b); k.lineTo(a + 18 - R() * 36, b + 26); k.stroke(); } });
  no(REG.pedra, k => { k.fillStyle = '#bbb'; k.fillRect(0, 0, T, T); sujo(k, 3000, .16, 9); });
  no(REG.grade, k => { k.fillStyle = '#39332c'; k.fillRect(0, 0, T, T); k.fillStyle = '#f2f2f2'; for (let i = 0; i < 12; i++) k.fillRect(i * 22 + 4, 0, 7, T); k.fillRect(0, 20, T, 9); k.fillRect(0, 220, T, 9); });
  const t = new THREE.CanvasTexture(c), te = new THREE.CanvasTexture(e); t.colorSpace = te.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return { t, te };
}

/* ---------- construtor de geometria mesclada ---------- */
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new V3(), _n = new V3(), _w = new V3();
class GB {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.si = null; this.reset(); }
  reset() { this.m = null; return this; }
  em(x, y, z, ry = 0, rx = 0, rz = 0, s = 1) { this.m = new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new V3(s, s, s)); return this; }
  get nv() { return this.p.length / 3; }
  vert(x, y, z, nx, ny, nz, u, v, c, r) {
    if (this.m) { _v.set(x, y, z).applyMatrix4(this.m); _n.set(nx, ny, nz).transformDirection(this.m); x = _v.x; y = _v.y; z = _v.z; nx = _n.x; ny = _n.y; nz = _n.z; }
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(c.r, c.g, c.b);
    this.u.push(((r % 4) + .012 + u * .976) / 4, 1 - ((r >> 2) + .012 + (1 - v) * .976) / 4);
    if (this.osso !== undefined) { this.si.push(this.osso, this.osso2 || 0); this.sw.push(1 - (this.peso2 || 0), this.peso2 || 0); }
    return this.p.length / 3 - 1;
  }
  quad(a, b, c, d, co, r = 0, uv) { // anti-horário visto de fora
    co = co.isColor ? co : cor(co);
    const x1 = b[0] - a[0], y1 = b[1] - a[1], z1 = b[2] - a[2], x2 = d[0] - a[0], y2 = d[1] - a[1], z2 = d[2] - a[2];
    let nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2; const l = hyp(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const U = uv || [0, 0, 1, 1], i = this.vert(a[0], a[1], a[2], nx, ny, nz, U[0], U[1], co, r); this.vert(b[0], b[1], b[2], nx, ny, nz, U[2], U[1], co, r); this.vert(c[0], c[1], c[2], nx, ny, nz, U[2], U[3], co, r); this.vert(d[0], d[1], d[2], nx, ny, nz, U[0], U[3], co, r);
    this.i.push(i, i + 1, i + 2, i, i + 2, i + 3); return this;
  }
  tri(a, b, c, co, r = 0) {
    co = co.isColor ? co : cor(co); const x1 = b[0] - a[0], y1 = b[1] - a[1], z1 = b[2] - a[2], x2 = c[0] - a[0], y2 = c[1] - a[1], z2 = c[2] - a[2];
    let nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2; const l = hyp(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const i = this.vert(...a, nx, ny, nz, 0, 0, co, r); this.vert(...b, nx, ny, nz, 1, 0, co, r); this.vert(...c, nx, ny, nz, .5, 1, co, r); this.i.push(i, i + 1, i + 2); return this;
  }
  // caixa apoiada em y; topo pode ter outra cor/região
  box(x, y, z, w, h, d, co, r = 0, o = {}) {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, t = y + h, tc = o.topo || co, tr = o.rt === undefined ? r : o.rt;
    this.quad([a, y, e], [b, y, e], [b, t, e], [a, t, e], co, r); this.quad([b, y, c], [a, y, c], [a, t, c], [b, t, c], co, r);
    this.quad([b, y, e], [b, y, c], [b, t, c], [b, t, e], co, r); this.quad([a, y, c], [a, y, e], [a, t, e], [a, t, c], co, r);
    if (!o.semTopo) this.quad([a, t, e], [b, t, e], [b, t, c], [a, t, c], tc, tr);
    if (o.fundo) this.quad([a, y, c], [b, y, c], [b, y, e], [a, y, e], co, r); return this;
  }
  // telhado de duas águas; cumeeira ao longo de x
  duasAguas(x, y, z, w, d, h, co, r, pa, ov = .3) {
    const a = x - w / 2 - ov, b = x + w / 2 + ov, c = z - d / 2 - ov, e = z + d / 2 + ov, k = ov * h / (d / 2), yb = y - k;
    this.quad([a, yb, e], [b, yb, e], [b, y + h, z], [a, y + h, z], co, r); this.quad([b, yb, c], [a, yb, c], [a, y + h, z], [b, y + h, z], co, r);
    this.quad([b, yb, e], [a, yb, e], [a, y + h - .1, z], [b, y + h - .1, z], '#5b3a26'); this.quad([a, yb, c], [b, yb, c], [b, y + h - .1, z], [a, y + h - .1, z], '#5b3a26');
    if (pa) { this.tri([x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x + w / 2, y + h, z], pa, REG.reboco); this.tri([x - w / 2, y, z - d / 2], [x - w / 2, y, z + d / 2], [x - w / 2, y + h, z], pa, REG.reboco); } return this;
  }
  cil(x, y, z, r0, r1, h, s, co, r = 0, o = {}) { // eixo: y (padrão), x ou z
    co = co.isColor ? co : cor(co); const ax = o.eixo || 'y', k = [], M = (a, b, c) => ax === 'y' ? [x + a, y + b, z + c] : ax === 'x' ? [x + b, y + a, z + c] : [x + a, y + c, z + b], ny = (r0 - r1) / (h || 1), rev = ax !== 'y';
    for (let i = 0; i <= s; i++) { const t = i / s * TAU, c = Math.cos(t), e = -Math.sin(t), N = ax === 'y' ? [c, ny, e] : ax === 'x' ? [ny, c, e] : [c, e, ny]; k.push(this.vert(...M(c * r0, 0, e * r0), ...N, i / s, 0, co, r)); this.vert(...M(c * r1, h, e * r1), ...N, i / s, 1, co, r); }
    for (let i = 0; i < s; i++) { const a = k[i], b = k[i + 1]; rev ? this.i.push(a, b + 1, b, a, a + 1, b + 1) : this.i.push(a, b, b + 1, a, b + 1, a + 1); }
    const tampa = (yy, rr, up) => { if (rr < .01) return; const N = ax === 'y' ? [0, up, 0] : ax === 'x' ? [up, 0, 0] : [0, 0, up], c0 = this.vert(...M(0, yy, 0), ...N, .5, .5, o.ct ? cor(o.ct) : co, r); let f; for (let i = 0; i <= s; i++) { const t = i / s * TAU, q = this.vert(...M(Math.cos(t) * rr, yy, -Math.sin(t) * rr), ...N, .5 + Math.cos(t) * .5, .5 + Math.sin(t) * .5, o.ct ? cor(o.ct) : co, r); if (i) { (up > 0) !== rev ? this.i.push(c0, f, q) : this.i.push(c0, q, f); } f = q; } };
    tampa(h, r1, 1); if (o.fundo) tampa(0, r0, -1); return this;
  }
  bola(x, y, z, a, b, c, co, s = 8, r = 0, o = {}) {
    co = co.isColor ? co : cor(co); const h = Math.max(3, s * .65 | 0), k0 = o.de || 0, k1 = o.ate || PI, w = [];
    for (let j = 0; j <= h; j++) { const f = k0 + (k1 - k0) * j / h, sf = Math.sin(f), cf = Math.cos(f); for (let i = 0; i <= s; i++) { const t = i / s * TAU, k = o.irr ? 1 + (hash2(((i % s) + (x * 7 | 0)) * 13, j * 7 + (z * 5 | 0)) - .5) * o.irr : 1, nx = Math.cos(t) * sf, nz = -Math.sin(t) * sf; const nl = hyp(nx / a, cf / b, nz / c) || 1; w.push(this.vert(x + nx * a * k, y + cf * b * k, z + nz * c * k, nx / a / nl, cf / b / nl, nz / c / nl, i / s, 1 - j / h, co, r)); } }
    for (let j = 0; j < h; j++) for (let i = 0; i < s; i++) { const a = w[j * (s + 1) + i], b = a + 1, c = a + s + 1, d = c + 1; this.i.push(a, c, b, b, c, d); } return this;
  }
  // casca por seções transversais: secs=[{pts:[[x,y]..],z,c}]
  casca(secs, co, r = 0, o = {}) {
    const N = secs[0].pts.length, lim = o.aberto ? N - 1 : N, base = [];
    for (let s = 0; s < secs.length; s++) for (let i = 0; i < N; i++) {
      const P = secs[s].pts, a = P[(i + N - 1) % N], b = P[(i + 1) % N], q = secs[Math.max(0, s - 1)], t = secs[Math.min(secs.length - 1, s + 1)];
      const ux = b[0] - a[0], uy = b[1] - a[1], vx = t.pts[i][0] - q.pts[i][0], vy = t.pts[i][1] - q.pts[i][1], vz = t.z - q.z; let nx = uy * vz, ny = -ux * vz, nz = ux * vy - uy * vx; const l = hyp(nx, ny, nz) || 1, sg = o.inv ? -1 : 1;
      const cc = secs[s].c ? secs[s].c(i) : co; base.push(this.vert(P[i][0], P[i][1], secs[s].z, nx / l * sg, ny / l * sg, nz / l * sg, i / N, s / (secs.length - 1), cc.isColor ? cc : cor(cc), r));
    }
    for (let s = 0; s < secs.length - 1; s++) for (let i = 0; i < lim; i++) { const a = base[s * N + i], b = base[s * N + (i + 1) % N], c = a + N, d = b + N; o.inv ? this.i.push(a, c, b, b, c, d) : this.i.push(a, b, c, b, d, c); }
    if (o.tampas) for (const [s, sg] of [[0, -1], [secs.length - 1, 1]]) { const P = secs[s].pts, cc = secs[s].c ? secs[s].c(0) : co, C = cc.isColor ? cc : cor(cc), k = P.map(p => this.vert(p[0], p[1], secs[s].z, 0, 0, sg, .5, .5, C, r)); for (let i = 1; i < N - 1; i++) (sg > 0) !== !!o.inv ? this.i.push(k[0], k[i], k[i + 1]) : this.i.push(k[0], k[i + 1], k[i]); }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.nv > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1)); return g;
  }
}

/* ---------- entrada ---------- */
const In = { k: {}, hit: {}, mx: 0, my: 0, toque: false, jx: 0, jy: 0, bot: {}, bhit: {}, trava: false };
addEventListener('keydown', e => { if (e.repeat) { if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); return; } In.k[e.code] = 1; In.hit[e.code] = 1; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'AltLeft'].includes(e.code)) e.preventDefault(); if (typeof aoTeclar === 'function') aoTeclar(e.code); });
addEventListener('keyup', e => { In.k[e.code] = 0; });
addEventListener('blur', () => { In.k = {}; In.bot = {}; });
const tecla = (...c) => c.some(k => In.k[k]), bateu = (...c) => c.some(k => In.hit[k]);

/* ---------- áudio sintetizado ---------- */
const Som = {
  ctx: null, vol: .7, est: 0, estacoes: ['Desligado', 'Rádio Sertão FM · baião', 'Piseiro 98', 'Viola & Cordel'],
  iniciar() {
    if (this.ctx) { this.ctx.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.ctx = new A(); this.m = c.createGain(); this.m.gain.value = this.vol; const k = c.createDynamicsCompressor(); this.m.connect(k); k.connect(c.destination);
    const b = this.ru = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.mo = c.createOscillator(); this.mo.type = 'sawtooth'; this.mo2 = c.createOscillator(); this.mo2.type = 'square'; this.mf = c.createBiquadFilter(); this.mf.type = 'lowpass'; this.mf.frequency.value = 300; this.mg = c.createGain(); this.mg.gain.value = 0; this.mo.connect(this.mf); this.mo2.connect(this.mf); this.mf.connect(this.mg); this.mg.connect(this.m); this.mo.start(); this.mo2.start();
    this.vn = c.createBufferSource(); this.vn.buffer = b; this.vn.loop = true; this.vf = c.createBiquadFilter(); this.vf.type = 'bandpass'; this.vf.frequency.value = 400; this.vg = c.createGain(); this.vg.gain.value = .015; this.vn.connect(this.vf); this.vf.connect(this.vg); this.vg.connect(this.m); this.vn.start();
    this.si = c.createOscillator(); this.si.type = 'triangle'; this.sg = c.createGain(); this.sg.gain.value = 0; this.si.connect(this.sg); this.sg.connect(this.m); this.si.start(); this.rg = c.createGain(); this.rg.gain.value = 0; this.rg.connect(this.m); this.prox = c.currentTime; this.passo = 0;
  },
  setVol(v) { this.vol = v; if (this.m) this.m.gain.value = v; },
  motor(on, rpm, carga, tipo) { if (!this.ctx) return; const t = this.ctx.currentTime, b = tipo === 'moto' ? 70 : tipo === 'pesado' ? 32 : tipo === 'aviao' ? 85 : 46; this.mo.frequency.setTargetAtTime(b + rpm * b * 2.6, t, .05); this.mo2.frequency.setTargetAtTime((b + rpm * b * 2.6) * .5, t, .05); this.mf.frequency.setTargetAtTime(180 + rpm * 700 + carga * 400, t, .06); this.mg.gain.setTargetAtTime(on ? .05 + carga * .05 : 0, t, .08); },
  vento(v) { if (this.ctx) this.vg.gain.setTargetAtTime(v, this.ctx.currentTime, .4); },
  sirene(v, t) { if (!this.ctx) return; this.si.frequency.value = 650 + 350 * Math.sin(t * 5); this.sg.gain.setTargetAtTime(v * .07, this.ctx.currentTime, .1); },
  nota(f, t, d, tipo = 'triangle', v = .2, dst) { if (!this.ctx) return; const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = tipo; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .012); g.gain.setTargetAtTime(0, t + d * .7, d * .15 + .01); o.connect(g); g.connect(dst || this.m); o.start(t); o.stop(t + d + .3); return o; },
  chi(t, d, f, q, v, dst, tp = 'bandpass') { if (!this.ctx) return; const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), l = c.createBiquadFilter(); s.buffer = this.ru; l.type = tp; l.frequency.value = f; l.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(l); l.connect(g); g.connect(dst || this.m); s.start(t, Math.random()); s.stop(t + d); },
  fx(n, dist = 0) {
    if (!this.ctx) return; const t = this.ctx.currentTime, v = clamp(1 - dist / 140, 0, 1) ** 1.6; if (v < .02) return; let o;
    switch (n) {
      case 'tiro': this.chi(t, .22, 900, .6, .9 * v, 0, 'lowpass'); this.chi(t, .06, 3200, .8, .5 * v); break;
      case 'escopeta': this.chi(t, .42, 500, .5, 1.3 * v, 0, 'lowpass'); break;
      case 'pedra': this.chi(t, .08, 2200, 2, .4 * v); break;
      case 'soco': this.chi(t, .1, 260, 1, 1 * v, 0, 'lowpass'); break;
      case 'batida': this.chi(t, .35, 420, .7, 1.1 * v, 0, 'lowpass'); this.chi(t, .2, 2600, 3, .3 * v); break;
      case 'boom': this.chi(t, 1.8, 160, .5, 2.6 * v, 0, 'lowpass'); this.chi(t, .5, 700, .5, 1 * v, 0, 'lowpass'); break;
      case 'buzina': this.nota(392, t, .35, 'square', .07 * v); this.nota(494, t, .35, 'square', .07 * v); break;
      case 'moeda': this.nota(988, t, .08, 'square', .06); this.nota(1319, t + .08, .25, 'square', .06); break;
      case 'clique': this.nota(700, t, .04, 'square', .04); break;
      case 'missao': [392, 494, 587, 784].forEach((f, i) => this.nota(f, t + i * .12, .3, 'sawtooth', .06)); break;
      case 'vitoria': [392, 440, 494, 587, 494, 587, 784].forEach((f, i) => this.nota(f, t + i * .13, .28, 'sawtooth', .07)); break;
      case 'derrota': [330, 294, 247, 196].forEach((f, i) => this.nota(f, t + i * .2, .4, 'sawtooth', .07)); break;
      case 'segredo': [523, 659, 784, 1047, 1319].forEach((f, i) => this.nota(f, t + i * .08, .4, 'sine', .12)); break;
      case 'sino': [523, 1046, 1569].forEach((f, i) => this.nota(f, t, 2, 'sine', .15 * v / (i + 1))); break;
      case 'trovao': this.chi(t, 3, 110, .4, 2, 0, 'lowpass'); break;
      case 'bode': o = this.nota(420, t, .5, 'sawtooth', .07 * v); if (o) for (let i = 0; i < 10; i++) o.frequency.setValueAtTime(i % 2 ? 380 : 450, t + i * .05); break;
      case 'boi': o = this.nota(130, t, 1.1, 'sawtooth', .1 * v); if (o) o.frequency.linearRampToValueAtTime(95, t + 1.1); break;
      case 'cao': this.chi(t, .1, 700, 3, .7 * v); this.chi(t + .22, .1, 650, 3, .7 * v); break;
      case 'agua': this.chi(t, .7, 1200, .6, .4 * v); break;
      case 'ufo': o = this.nota(300, t, 1.6, 'sine', .1 * v); if (o) o.frequency.linearRampToValueAtTime(1200, t + 1.5); break;
    }
  },
  // sequenciador do rádio: melodias geradas no modo mixolídio, sem músicas de terceiros
  radio(on) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, e = this.est; this.rg.gain.setTargetAtTime(on && e ? .55 : 0, t, .15); if (!on || !e) { this.prox = t; return; }
    const bpm = [0, 118, 152, 84][e], d = 60 / bpm / 4; if (this.prox < t) this.prox = t + .05;
    while (this.prox < t + .25) {
      const p = this.passo++, s = p % 16, q = this.prox, comp = (p >> 4), ton = [0, 196, 220, 174.6][e], N = [0, 2, 4, 5, 7, 9, 10], ac = [[0, 4, 7], [5, 9, 12], [0, 4, 7], [7, 11, 14]][(comp >> 1) % 4], f = n => ton * 2 ** (n / 12);
      if (e === 1) { if ([0, 3, 8, 11].includes(s)) this.nota(s % 8 ? 72 : 58, q, .16, 'sine', .55, this.rg); if (s % 4 === 2) this.chi(q, .05, 2400, 2, .16, this.rg); this.chi(q, s % 4 === 0 ? .12 : .03, 8200, 7, s % 4 === 0 ? .16 : .08, this.rg); }
      if (e === 2) { if (s % 4 === 0 || s === 6 || s === 14) this.nota(62, q, .13, 'sine', .6, this.rg); if (s === 4 || s === 12 || s === 7 || s === 15) this.chi(q, .09, 1800, .9, .3, this.rg); if (s % 2) this.chi(q, .02, 9000, 5, .09, this.rg); this.nota(f(ac[0]) / 4 * (s % 8 === 6 ? 1.5 : 1), q, .1, 'square', s % 2 ? 0.0001 : .05, this.rg); }
      if (e === 3 && s % 2 === 0) this.nota(f(ac[(s / 2) % 3]) / 2, q, .4, 'triangle', .12, this.rg);
      if ((s % 8 === 2 || s % 8 === 6) && e !== 3) ac.forEach(n => this.nota(f(n), q, .1, 'sawtooth', .022, this.rg));
      const fr = (comp >> 2) % 6, h = hash2(fr * 31 + (comp % 4) * 7 + e * 101, s); if (s % (e === 3 ? 2 : 1) === 0 && h < (s % 4 === 0 ? .85 : .4)) { const g = Math.floor(hash2(s + fr * 17, comp % 4 + e) * 8), n = N[g % 7] + (g > 6 ? 12 : 0) + (s % 8 === 0 ? 0 : 0); this.nota(f(s === 0 ? ac[h * 9 % 3 | 0] : n) * (e === 3 ? 1 : 2), q, d * (h < .2 ? 2.6 : 1.3), e === 3 ? 'triangle' : 'sawtooth', e === 3 ? .16 : .045, this.rg); }
      this.prox += d;
    }
  }
};

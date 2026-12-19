// Texturas procedurais (geradas em canvas) com mapas de normal: asfalto, paralelepípedo,
// terra, calçada, reboco, telhas, fachadas, folhagem etc.
import * as THREE from 'three';
import { tileNoise, mulberry32, clamp } from './util.js';

const cache = {};
let ANISO = 4;
export function setAniso(a) { ANISO = a; }

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function toTex(c, { srgb = true, repeat = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = ANISO;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

// height (Float32Array w*h, 0..1) -> canvas de normal map
function normalFromHeight(hgt, w, h, strength = 2) {
  const c = canvas(w, h), ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h); const d = img.data;
  const at = (x, y) => hgt[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
    const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    let nx = -dx, ny = dy, nz = 1; const l = Math.hypot(nx, ny, nz);
    nx /= l; ny /= l; nz /= l;
    const i = (y * w + x) * 4;
    d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0); return c;
}
function roughFromHeight(hgt, w, h, base, amp) {
  const c = canvas(w, h), ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h); const d = img.data;
  for (let i = 0; i < w * h; i++) { const v = clamp(base + (hgt[i] - 0.5) * amp, 0, 1) * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  ctx.putImageData(img, 0, 0); return c;
}

function makeSet(key, w, h, fill, opts = {}) {
  if (cache[key]) return cache[key];
  const c = canvas(w, h), ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const hgt = new Float32Array(w * h);
  fill(img.data, hgt, w, h, ctx);
  ctx.putImageData(img, 0, 0);
  if (opts.post) opts.post(ctx, hgt, w, h);
  const set = {
    map: toTex(c),
    normalMap: toTex(normalFromHeight(hgt, w, h, opts.nstr || 3), { srgb: false }),
    roughnessMap: opts.rough ? toTex(roughFromHeight(hgt, w, h, opts.rough[0], opts.rough[1]), { srgb: false }) : null,
  };
  cache[key] = set; return set;
}

// --------------------------------------------------------------- asfalto com faixas
export function asphalt(marked = true) {
  return makeSet('asphalt' + marked, 512, 1024, (d, hgt, w, h) => {
    const rnd = mulberry32(11);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = tileNoise(x / 16, y / 16, 32, 4);
      const g = rnd();
      let v = 58 + n * 30 + (g > 0.93 ? 35 * rnd() : 0) - (g < 0.04 ? 20 : 0);
      // desgaste nas trilhas de roda
      const u = x / w;
      const wear = Math.exp(-Math.pow((u - 0.27) / 0.06, 2)) + Math.exp(-Math.pow((u - 0.73) / 0.06, 2));
      v += wear * 10;
      const big = tileNoise(x / 128, y / 128, 4, 3);
      v *= 0.85 + big * 0.3;
      const i = (y * w + x) * 4;
      d[i] = v; d[i + 1] = v; d[i + 2] = v * 1.03; d[i + 3] = 255;
      hgt[y * w + x] = n * 0.6 + (g > 0.93 ? 0.4 : 0);
    }
  }, {
    nstr: 2.5, rough: [0.82, 0.25],
    post: (ctx, hgt, w, h) => {
      const rnd = mulberry32(5);
      // rachaduras e remendos
      ctx.strokeStyle = 'rgba(20,20,20,0.55)'; ctx.lineWidth = 1.2;
      for (let k = 0; k < 9; k++) {
        let x = rnd() * w, y = rnd() * h; ctx.beginPath(); ctx.moveTo(x, y);
        for (let s = 0; s < 14; s++) { x += (rnd() - 0.5) * 22; y += (rnd() - 0.3) * 18; ctx.lineTo(x, y); }
        ctx.stroke();
      }
      for (let k = 0; k < 3; k++) { ctx.fillStyle = `rgba(30,30,32,${0.25 + rnd() * 0.2})`; ctx.fillRect(rnd() * w * 0.7, rnd() * h, 60 + rnd() * 90, 40 + rnd() * 120); }
      ctx.fillStyle = 'rgba(25,22,18,0.25)';
      for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.ellipse(w * (0.4 + rnd() * 0.2), rnd() * h, 10 + rnd() * 18, 20 + rnd() * 30, 0, 0, 6.3); ctx.fill(); }
      if (marked) {
        // bordas brancas e eixo amarelo tracejado (padrão das rodovias brasileiras)
        ctx.fillStyle = 'rgba(235,235,225,0.92)';
        ctx.fillRect(w * 0.035, 0, w * 0.022, h); ctx.fillRect(w * 0.943, 0, w * 0.022, h);
        ctx.fillStyle = 'rgba(240,190,40,0.95)';
        for (let y = 0; y < h; y += 256) ctx.fillRect(w * 0.49, y, w * 0.02, 128);
      }
    },
  });
}

// --------------------------------------------------------------- paralelepípedo (calçamento)
export function pavingStones() {
  return makeSet('paving', 512, 512, (d, hgt, w, h) => {
    const rnd = mulberry32(21);
    // linhas irregulares de pedras: cada fileira tem altura ~ 40px (≈16cm em 2m)
    const rows = []; let y = 0;
    while (y < h) { const rh = 34 + Math.floor(rnd() * 10); rows.push([y, Math.min(h, y + rh)]); y += rh; }
    rows[rows.length - 1][1] = h;
    const stoneId = new Int32Array(w * h).fill(-1); const tone = [];
    let id = 0;
    rows.forEach(([y0, y1]) => {
      let x = Math.floor(rnd() * 30) - 30;
      while (x < w) {
        const sw = 38 + Math.floor(rnd() * 30);
        const t = 0.86 + rnd() * 0.28; tone.push([t, rnd()]);
        for (let yy = y0; yy < y1; yy++) for (let xx = x; xx < x + sw; xx++) {
          const xw = ((xx % w) + w) % w;
          stoneId[yy * w + xw] = id;
        }
        x += sw; id++;
      }
    });
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
      const sid = stoneId[yy * w + xx];
      // distância à junta
      let edge = 0;
      for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) {
        const ox = (xx + dx + w) % w, oy = (yy + dy + h) % h;
        if (stoneId[oy * w + ox] !== sid) edge++;
      }
      const n = tileNoise(xx / 6, yy / 6, 512 / 6 | 0, 3);
      const [t, hue] = tone[sid] || [1, 0];
      const i = (yy * w + xx) * 4;
      if (edge > 0) {
        const v = 80 + n * 25; d[i] = v * 1.1; d[i + 1] = v; d[i + 2] = v * 0.85; hgt[yy * w + xx] = 0.1 + n * 0.1;
      } else {
        const v = (120 + n * 60) * t;
        d[i] = v * (1.02 + hue * 0.08); d[i + 1] = v * 0.98; d[i + 2] = v * (0.9 - hue * 0.05);
        hgt[yy * w + xx] = 0.65 + n * 0.35;
      }
      d[i + 3] = 255;
    }
  }, { nstr: 6, rough: [0.7, 0.4] });
}

// --------------------------------------------------------------- estrada de terra do sertão
export function dirt() {
  return makeSet('dirt', 512, 512, (d, hgt, w, h) => {
    const rnd = mulberry32(31);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = tileNoise(x / 20, y / 20, 512 / 20 | 0 || 1, 5);
      const m = tileNoise(x / 90, y / 90, 4, 2);
      const g = rnd();
      const u = x / w;
      const track = Math.exp(-Math.pow((u - 0.3) / 0.07, 2)) + Math.exp(-Math.pow((u - 0.7) / 0.07, 2));
      let r = 150 + n * 50 - track * 18, gg = 105 + n * 40 - track * 14, b = 72 + n * 30 - track * 10;
      r *= 0.85 + m * 0.3; gg *= 0.85 + m * 0.3; b *= 0.85 + m * 0.3;
      let hh = n * 0.7 - track * 0.15;
      if (g > 0.985) { const s = 0.6 + rnd() * 0.6; r = 170 * s; gg = 160 * s; b = 145 * s; hh += 0.5; }
      const i = (y * w + x) * 4;
      d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = 255; hgt[y * w + x] = hh;
    }
  }, { nstr: 4, rough: [0.95, 0.1] });
}

// --------------------------------------------------------------- calçada de cimento
export function sidewalk() {
  return makeSet('sidewalk', 256, 256, (d, hgt, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = tileNoise(x / 10, y / 10, 25, 4);
      const joint = (x % 128 < 2 || y % 128 < 2);
      const v = joint ? 95 : 165 + n * 40;
      const i = (y * w + x) * 4; d[i] = v; d[i + 1] = v * 0.98; d[i + 2] = v * 0.93; d[i + 3] = 255;
      hgt[y * w + x] = joint ? 0 : 0.6 + n * 0.3;
    }
  }, { nstr: 3, rough: [0.85, 0.2] });
}

// --------------------------------------------------------------- detalhe do terreno (multiplicativo)
export function groundDetail() {
  return makeSet('ground', 512, 512, (d, hgt, w, h) => {
    const rnd = mulberry32(41);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = tileNoise(x / 12, y / 12, 512 / 12 | 0, 5);
      const g = rnd();
      let v = 118 + (n - 0.5) * 90;
      let hh = n;
      if (g > 0.992) { v += 50; hh += 0.6; }
      if (g < 0.01) { v -= 40; }
      const i = (y * w + x) * 4; d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = 255; hgt[y * w + x] = hh;
    }
  }, {
    nstr: 5, post: (ctx, hgt, w, h) => {
      // capim seco
      const rnd = mulberry32(42);
      for (let k = 0; k < 1400; k++) {
        const x = rnd() * w, y = rnd() * h, l = 4 + rnd() * 9, a = rnd() * 6.28;
        ctx.strokeStyle = `rgba(${170 + rnd() * 60},${150 + rnd() * 50},${90 + rnd() * 40},0.5)`;
        ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
      }
    },
  });
}

// --------------------------------------------------------------- telhas cerâmicas (telha colonial)
export function roofTiles() {
  return makeSet('roof', 256, 256, (d, hgt, w, h) => {
    const rnd = mulberry32(51);
    const tw = 32, th = 48; // telha ~ 16cm x 24cm (256px = 1.3m)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const row = Math.floor(y / th);
      const xo = (x + (row % 2) * tw / 2) % w;
      const cx = (xo % tw) / tw; // 0..1 dentro da telha
      const cy = (y % th) / th;
      const curve = Math.sin(cx * Math.PI);
      const shade = 0.55 + curve * 0.45 - cy * 0.12 + (cy > 0.9 ? -0.35 : 0);
      const tid = Math.floor(xo / tw) + row * 31;
      const var1 = (Math.sin(tid * 12.9898) * 43758.5453) % 1;
      const n = tileNoise(x / 6, y / 6, 256 / 6 | 0, 3);
      const age = tileNoise(x / 40, y / 40, 6, 2);
      let r = (150 + var1 * 40 + n * 30) * shade, g = (70 + var1 * 20 + n * 15) * shade, b = (40 + n * 12) * shade;
      // musgo/sujeira escura
      const dirtF = Math.max(0, age - 0.55) * 1.6;
      r = r * (1 - dirtF * 0.5); g = g * (1 - dirtF * 0.35); b = b * (1 - dirtF * 0.3);
      const i = (y * w + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
      hgt[y * w + x] = curve * 0.8 + (cy > 0.9 ? -0.3 : 0);
      void rnd;
    }
  }, { nstr: 4, rough: [0.75, 0.3] });
}

// --------------------------------------------------------------- atlas de fachadas (4x4 módulos de 3m x 3m)
// alpha = máscara de pintura (1 = parede, recebe a cor da casa; 0 = mantém a cor do detalhe)
export const FACADE = { PLAIN: 0, WIN_GRILLE: 1, WIN_SHUTTER: 2, DOOR_WOOD: 3, GATE: 4, SHOP_ROLL: 5, WIN_GLASS: 6, DOOR_WIN: 7, PLAIN2: 8, WIN_SMALL: 9, SHOP_GLASS: 10, GARAGE: 11 };
export function facadeAtlas() {
  if (cache.facade) return cache.facade;
  const S = 256, N = 4, W = S * N;
  const c = canvas(W, W), ctx = c.getContext('2d');
  const hc = canvas(W, W), hx = hc.getContext('2d');
  const rnd = mulberry32(61);
  // base: reboco
  const img = ctx.createImageData(W, W); const d = img.data;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const n = tileNoise(x / 8, y / 8, W / 8, 4); const m = tileNoise(x / 60, y / 60, W / 60 | 0, 2);
    const v = 215 + (n - 0.5) * 40 - Math.max(0, m - 0.6) * 60;
    const i = (y * W + x) * 4; d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  hx.fillStyle = '#808080'; hx.fillRect(0, 0, W, W);
  const cell = (id) => [(id % N) * S, Math.floor(id / N) * S];
  // detalhes (mascarados: alpha 0 => cor própria). Desenhamos com 'source-over' cor sólida, depois ajustamos alpha por pixel.
  const mask = canvas(W, W), mx = mask.getContext('2d'); mx.fillStyle = '#fff'; mx.fillRect(0, 0, W, W);
  const lc = canvas(W, W), lx = lc.getContext('2d'); lx.fillStyle = '#000'; lx.fillRect(0, 0, W, W);
  const box = (x, y, w, h, col, hcol = '#404040') => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); mx.fillStyle = '#000'; mx.fillRect(x, y, w, h); hx.fillStyle = hcol; hx.fillRect(x, y, w, h); };
  const frame = (x, y, w, h, t, col) => { box(x - t, y - t, w + 2 * t, t, col, '#b0b0b0'); box(x - t, y + h, w + 2 * t, t, col, '#b0b0b0'); box(x - t, y, t, h, col, '#b0b0b0'); box(x + w, y, t, h, col, '#b0b0b0'); };
  const glass = (x, y, w, h) => {
    // vidro refletindo o céu + interior escuro, com caixilho branco e peitoril
    const g = ctx.createLinearGradient(x, y, x, y + h); g.addColorStop(0, '#a9bfcf'); g.addColorStop(0.45, '#6d8697'); g.addColorStop(0.5, '#3a4852'); g.addColorStop(1, '#1f282e');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.moveTo(x + w * 0.15, y); ctx.lineTo(x + w * 0.4, y); ctx.lineTo(x + w * 0.1, y + h); ctx.lineTo(x - w * 0.15 + w * 0.15, y + h); ctx.closePath(); ctx.fill();
    // cortina em algumas janelas
    if (rnd() < 0.5) { ctx.fillStyle = ['rgba(200,160,120,0.55)', 'rgba(180,60,60,0.45)', 'rgba(230,230,210,0.6)'][Math.floor(rnd() * 3)]; ctx.fillRect(x + 2, y + h * 0.45, w * 0.45, h * 0.55 - 2); }
    ctx.strokeStyle = '#f1efe8'; ctx.lineWidth = 4; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
    ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.stroke();
    mx.fillStyle = '#000'; mx.fillRect(x, y, w, h); hx.fillStyle = '#303030'; hx.fillRect(x, y, w, h);
    lx.fillStyle = ['#ffd9a0', '#fff2d8', '#ffc880', '#dfe8ff'][Math.floor(rnd() * 4)]; lx.fillRect(x + 4, y + 4, w - 8, h - 8);
    // peitoril
    ctx.fillStyle = '#e6e2d8'; ctx.fillRect(x - 8, y + h + 2, w + 16, 7); mx.fillStyle = '#000'; mx.fillRect(x - 8, y + h + 2, w + 16, 7); hx.fillStyle = '#d0d0d0'; hx.fillRect(x - 8, y + h + 2, w + 16, 7);
  };
  const grille = (x, y, w, h) => { ctx.strokeStyle = '#222'; ctx.lineWidth = 3; for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(x + (w * i) / 6, y); ctx.lineTo(x + (w * i) / 6, y + h); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(x, y + h / 2); ctx.lineTo(x + w, y + h / 2); ctx.stroke(); };
  // barrado inferior e friso superior em todas as células (parte tingida mais escura)
  for (let id = 0; id < N * N; id++) {
    const [x0, y0] = cell(id);
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(x0, y0, S, 10);
    // manchas de umidade
    for (let k = 0; k < 2; k++) { const gx = x0 + rnd() * S, g = ctx.createRadialGradient(gx, y0 + S, 5, gx, y0 + S, 70); g.addColorStop(0, 'rgba(60,50,30,0.25)'); g.addColorStop(1, 'rgba(60,50,30,0)'); ctx.fillStyle = g; ctx.fillRect(x0, y0, S, S); }
  }
  const wood = ['#6b3e1f', '#2f5d3a', '#1f4f7a', '#7a2a1f', '#5a4632'];
  // 1: janela com grade
  { const [x, y] = cell(1); frame(x + 70, y + 70, 116, 100, 8, '#e8e4da'); glass(x + 70, y + 70, 116, 100); grille(x + 70, y + 70, 116, 100); }
  // 2: janela de madeira (venezianas)
  { const [x, y] = cell(2); frame(x + 74, y + 66, 108, 110, 8, '#efe9dd'); const col = wood[1]; box(x + 74, y + 66, 54, 110, col); box(x + 128, y + 66, 54, 110, col); ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2; for (let k = 0; k < 11; k++) { ctx.beginPath(); ctx.moveTo(x + 74, y + 72 + k * 10); ctx.lineTo(x + 182, y + 72 + k * 10); ctx.stroke(); } }
  // 3: porta de madeira
  { const [x, y] = cell(3); frame(x + 88, y + 40, 80, 216, 8, '#efe9dd'); box(x + 88, y + 40, 80, 216, wood[0]); ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 3; ctx.strokeRect(x + 98, y + 55, 60, 80); ctx.strokeRect(x + 98, y + 150, 60, 90); ctx.fillStyle = '#c9a43a'; ctx.fillRect(x + 152, y + 150, 6, 10); }
  // 4: portão de ferro
  { const [x, y] = cell(4); box(x + 20, y + 60, 216, 196, '#2b2b2b'); ctx.strokeStyle = '#555'; ctx.lineWidth = 4; for (let k = 0; k < 20; k++) { ctx.beginPath(); ctx.moveTo(x + 24 + k * 11, y + 62); ctx.lineTo(x + 24 + k * 11, y + 254); ctx.stroke(); } }
  // 5: porta de aço de enrolar (comércio)
  { const [x, y] = cell(5); box(x + 14, y + 36, 228, 220, '#8d9298', '#909090'); ctx.fillStyle = 'rgba(0,0,0,0.25)'; for (let k = 0; k < 28; k++) ctx.fillRect(x + 14, y + 40 + k * 8, 228, 2); }
  // 6: janela de vidro moderna
  { const [x, y] = cell(6); frame(x + 50, y + 70, 156, 100, 6, '#d0d0d0'); glass(x + 50, y + 70, 156, 100); box(x + 126, y + 70, 4, 100, '#cfcfcf'); }
  // 7: porta + janelinha
  { const [x, y] = cell(7); frame(x + 30, y + 40, 76, 216, 7, '#efe9dd'); box(x + 30, y + 40, 76, 216, wood[2]); frame(x + 140, y + 80, 80, 80, 7, '#efe9dd'); glass(x + 140, y + 80, 80, 80); grille(x + 140, y + 80, 80, 80); }
  // 8: parede com tubulação/medidor
  { const [x, y] = cell(8); box(x + 200, y + 140, 30, 40, '#ccc', '#999'); }
  // 9: janela pequena (banheiro/basculante)
  { const [x, y] = cell(9); frame(x + 100, y + 60, 56, 40, 6, '#eee'); glass(x + 100, y + 60, 56, 40); }
  // 10: vitrine de loja
  { const [x, y] = cell(10); glass(x + 10, y + 50, 236, 206); box(x + 10, y + 148, 236, 4, '#999'); box(x + 126, y + 50, 4, 206, '#999'); }
  // 11: garagem
  { const [x, y] = cell(11); box(x + 18, y + 50, 220, 206, '#ddd', '#a0a0a0'); ctx.fillStyle = 'rgba(0,0,0,0.12)'; for (let k = 0; k < 12; k++) ctx.fillRect(x + 18, y + 52 + k * 17, 220, 3); }
  // 12-15: variações de parede com placas, ar condicionado etc.
  { const [x, y] = cell(12); box(x + 60, y + 30, 136, 50, '#b8322c'); ctx.fillStyle = '#fff'; ctx.font = 'bold 30px sans-serif'; ctx.fillText('BAR', x + 98, y + 66); glass(x + 40, y + 100, 176, 156); }
  { const [x, y] = cell(13); frame(x + 70, y + 70, 116, 100, 8, '#e8e4da'); glass(x + 70, y + 70, 116, 100); box(x + 150, y + 30, 60, 30, '#e8e8e8', '#a0a0a0'); }
  { const [x, y] = cell(14); box(x + 40, y + 40, 176, 216, '#3b3b3b'); for (let k = 0; k < 8; k++) { ctx.strokeStyle = '#777'; ctx.beginPath(); ctx.moveTo(x + 40 + k * 22, y + 40); ctx.lineTo(x + 40 + k * 22, y + 256); ctx.stroke(); } }
  { const [x, y] = cell(15); frame(x + 60, y + 60, 60, 120, 6, '#efe9dd'); glass(x + 60, y + 60, 60, 120); frame(x + 140, y + 60, 60, 120, 6, '#efe9dd'); glass(x + 140, y + 60, 60, 120); grille(x + 60, y + 60, 140, 120); }
  // aplica a máscara no canal alpha
  const hd = hx.getImageData(0, 0, W, W).data; const hgt = new Float32Array(W * W);
  for (let i = 0; i < W * W; i++) hgt[i] = hd[i * 4] / 255 + (tileNoise((i % W) / 6, Math.floor(i / W) / 6, W / 6, 2) - 0.5) * 0.08;
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = ANISO;
  map.premultiplyAlpha = false;
  const normalMap = toTex(normalFromHeight(hgt, W, W, 4), { srgb: false, repeat: false });
  const emissiveMap = new THREE.CanvasTexture(lc); emissiveMap.colorSpace = THREE.SRGBColorSpace;
  const maskMap = new THREE.CanvasTexture(mask); maskMap.colorSpace = THREE.NoColorSpace;
  cache.facade = { map, normalMap, emissiveMap, maskMap, cells: N };
  return cache.facade;
}

// --------------------------------------------------------------- folhagem (alpha) para copas
export function foliage(kind = 'caatinga') {
  return cache['fol' + kind] || (cache['fol' + kind] = (() => {
    const S = 256, c = canvas(S, S), ctx = c.getContext('2d');
    const rnd = mulberry32(kind.length * 77);
    ctx.clearRect(0, 0, S, S);
    const pal = kind === 'green' ? [[60, 95, 40], [80, 120, 50], [45, 75, 30]] : kind === 'dry' ? [[120, 110, 80], [95, 90, 65], [140, 125, 90]] : [[85, 105, 55], [110, 120, 70], [70, 85, 45], [130, 125, 85]];
    // galhos
    ctx.strokeStyle = 'rgba(70,55,40,1)';
    for (let k = 0; k < 14; k++) { ctx.lineWidth = 1 + rnd() * 2; ctx.beginPath(); const a = rnd() * 6.28; ctx.moveTo(S / 2, S / 2); ctx.lineTo(S / 2 + Math.cos(a) * S * 0.45, S / 2 + Math.sin(a) * S * 0.45); ctx.stroke(); }
    const dens = kind === 'dry' ? 500 : 1400;
    for (let k = 0; k < dens; k++) {
      const a = rnd() * 6.28, r = Math.sqrt(rnd()) * S * 0.46;
      const x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r;
      const p = pal[Math.floor(rnd() * pal.length)], s = 0.7 + rnd() * 0.5;
      ctx.fillStyle = `rgb(${p[0] * s | 0},${p[1] * s | 0},${p[2] * s | 0})`;
      ctx.beginPath(); ctx.ellipse(x, y, 2 + rnd() * 4, 1.5 + rnd() * 2.5, rnd() * 3, 0, 6.3); ctx.fill();
    }
    const t = toTex(c, { repeat: false }); return t;
  })());
}

// --------------------------------------------------------------- cactos (mandacaru) - textura de costelas
export function cactusTex() {
  return makeSet('cactus', 128, 256, (d, hgt, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const rib = Math.abs(Math.sin((x / w) * Math.PI * 8));
      const n = tileNoise(x / 5, y / 5, 25, 3);
      const i = (y * w + x) * 4;
      d[i] = 60 + rib * 30 + n * 20; d[i + 1] = 95 + rib * 40 + n * 20; d[i + 2] = 60 + rib * 20; d[i + 3] = 255;
      hgt[y * w + x] = rib;
    }
  }, { nstr: 3 });
}

// --------------------------------------------------------------- casca de árvore
export function barkTex() {
  return makeSet('bark', 128, 256, (d, hgt, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = tileNoise(x / 4, y / 24, 32, 4);
      const i = (y * w + x) * 4; const v = 70 + n * 70;
      d[i] = v * 1.05; d[i + 1] = v * 0.95; d[i + 2] = v * 0.85; d[i + 3] = 255; hgt[y * w + x] = n;
    }
  }, { nstr: 5 });
}

// --------------------------------------------------------------- pintura metálica com flocos (moto)
export function flakeNormal() {
  return cache.flake || (cache.flake = (() => {
    const S = 128; const hgt = new Float32Array(S * S); const rnd = mulberry32(71);
    for (let i = 0; i < S * S; i++) hgt[i] = rnd();
    return toTex(normalFromHeight(hgt, S, S, 0.6), { srgb: false });
  })());
}

// --------------------------------------------------------------- bandeira/logotipos de texto
export function textTexture(text, { w = 512, h = 128, bg = '#c62828', fg = '#fff', font = 'bold 64px sans-serif' } = {}) {
  const c = canvas(w, h), ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = fg; ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2);
  return toTex(c, { repeat: false });
}

// --------------------------------------------------------------- gotas de chuva no "visor"/tela
export function rainStreak() {
  return cache.rain || (cache.rain = (() => {
    const c = canvas(16, 128), ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(200,210,230,0)'); g.addColorStop(1, 'rgba(200,210,230,0.65)');
    ctx.fillStyle = g; ctx.fillRect(7, 0, 2, 128); return toTex(c, { repeat: false });
  })());
}

// --------------------------------------------------------------- tufo de capim seco (alpha)
export function grassTuft() {
  return cache.grass || (cache.grass = (() => {
    const W = 128, H = 128, c = canvas(W, H), ctx = c.getContext('2d'); const rnd = mulberry32(81);
    for (let k = 0; k < 70; k++) {
      const x = 10 + rnd() * 108, h = 40 + rnd() * 80, lean = (rnd() - 0.5) * 40;
      const g = rnd(); ctx.strokeStyle = g < 0.3 ? `rgb(${120 + rnd() * 40},${130 + rnd() * 30},${60 + rnd() * 20})` : `rgb(${175 + rnd() * 50},${150 + rnd() * 40},${90 + rnd() * 40})`;
      ctx.lineWidth = 1.2 + rnd() * 1.5; ctx.beginPath(); ctx.moveTo(x, H); ctx.quadraticCurveTo(x + lean * 0.3, H - h * 0.6, x + lean, H - h); ctx.stroke();
    }
    return toTex(c, { repeat: false });
  })());
}
// --------------------------------------------------------------- nuvens (cúmulos) para o domo do céu
export function cloudTex() {
  return cache.cloud || (cache.cloud = (() => {
    const S = 512, c = canvas(S, S), ctx = c.getContext('2d'); const img = ctx.createImageData(S, S); const d = img.data;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const n = tileNoise(x / 64, y / 64, 8, 6);
      const a = clamp((n - 0.48) * 3.2, 0, 1);
      const i = (y * S + x) * 4; const v = 255 - (1 - a) * 40 - a * 30 * tileNoise(x / 20, y / 20, 25, 2);
      d[i] = v; d[i + 1] = v; d[i + 2] = v + 4; d[i + 3] = a * 255;
    }
    ctx.putImageData(img, 0, 0);
    return toTex(c);
  })());
}

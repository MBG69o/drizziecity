#!/usr/bin/env python3
"""
Gera um modelo de veiculo para GTA San Andreas (PC) inspirado no render
conceitual de sedan esportivo vermelho com asa traseira (estilo "Evo XI").

Saidas (na pasta ../build):
  evo11.dff  - modelo RenderWare 3.6 (versao 0x1803FFFF) com hierarquia de
               carro do SA, colisao COL3 embutida e LOD (chassis_vlo)
  evo11.txd  - dicionario de texturas minimo (o modelo usa apenas cores de
               material + a textura global vehiclelights128 do vehicle.txd)
  evo11.obj  - copia do modelo para conferir/editar no Blender/ZModeler

Eixos do GTA: X = direita, Y = frente, Z = cima. Unidade = metro.
Uso:  python3 build_evo11.py
"""
import math
import os
import struct

import numpy as np

RW_VERSION = 0x1803FFFF

# ---------------------------------------------------------------------------
# Materiais  (cores especiais do SA: pintura e luzes)
# ---------------------------------------------------------------------------
LIGHTS_TEX = "vehiclelights128"
MATERIALS = [
    # nome,            RGBA,                textura
    ("paint1",        (60, 255, 0, 255),   None),        # 0 cor primaria (carcols)
    ("glass",         (12, 14, 18, 215),   None),        # 1 vidro escuro
    ("black",         (12, 12, 12, 255),   None),        # 2 plastico preto / grade
    ("chrome",        (190, 190, 195, 255), None),       # 3 friso cromado
    ("headlight_l",   (255, 175, 0, 255),  LIGHTS_TEX),  # 4 farol esquerdo
    ("headlight_r",   (0, 255, 200, 255),  LIGHTS_TEX),  # 5 farol direito
    ("taillight_l",   (185, 255, 0, 255),  LIGHTS_TEX),  # 6 lanterna esquerda
    ("taillight_r",   (255, 60, 0, 255),   LIGHTS_TEX),  # 7 lanterna direita
    ("carbon",        (32, 32, 34, 255),   None),        # 8 saias / splitter
    ("tire",          (18, 18, 18, 255),   None),        # 9 pneu
    ("rim",           (22, 22, 24, 255),   None),        # 10 roda preta
    ("plate",         (225, 225, 225, 255), None),       # 11 placa
    ("caliper",       (170, 20, 20, 255),  None),        # 12 pinca de freio
    ("intercooler",   (95, 95, 100, 255),  None),        # 13 colmeia do intercooler
    ("redlens",       (120, 0, 0, 255),    None),        # 14 lente vermelha (refletor)
]
M = {name: i for i, (name, _, _) in enumerate(MATERIALS)}


# ---------------------------------------------------------------------------
# Malha simples
# ---------------------------------------------------------------------------
class Mesh:
    def __init__(self):
        self.v = []    # posicoes
        self.n = []    # normais
        self.uv = []
        self.f = []    # (a, b, c, mat)

    def add_part(self, verts, faces, mat, smooth=True, uvs=None, outward=None):
        """verts: lista (x,y,z); faces: lista de tuplas de indices (tri/quad).
        mat: int ou lista por face. outward(centro_da_face) -> vetor que aponta
        para fora; se dado, corrige a ordem dos vertices de cada triangulo."""
        verts = np.asarray(verts, dtype=np.float64)
        mats = mat if isinstance(mat, (list, tuple)) else [mat] * len(faces)
        tris, tmats = [], []
        for face, m in zip(faces, mats):
            for k in range(1, len(face) - 1):
                t = (face[0], face[k], face[k + 1])
                if outward is not None:
                    pa, pb, pc = verts[t[0]], verts[t[1]], verts[t[2]]
                    n = np.cross(pb - pa, pc - pa)
                    if np.dot(n, outward((pa + pb + pc) / 3)) < 0:
                        t = (t[0], t[2], t[1])
                tris.append(t)
                tmats.append(m)
        if uvs is None:
            uvs = np.stack([verts[:, 0] * 0.5 + verts[:, 1] * 0.25,
                            verts[:, 2] * 0.5 + verts[:, 1] * 0.25], axis=1)
        uvs = np.asarray(uvs, dtype=np.float64)
        if smooth:
            normals = np.zeros_like(verts)
            for (a, b, c) in tris:
                fn = np.cross(verts[b] - verts[a], verts[c] - verts[a])
                normals[a] += fn
                normals[b] += fn
                normals[c] += fn
            ln = np.linalg.norm(normals, axis=1, keepdims=True)
            ln[ln == 0] = 1
            normals /= ln
            base = len(self.v)
            self.v += list(map(tuple, verts))
            self.n += list(map(tuple, normals))
            self.uv += list(map(tuple, uvs))
            for (a, b, c), m in zip(tris, tmats):
                if _degenerate(verts[a], verts[b], verts[c]):
                    continue
                self.f.append((base + a, base + b, base + c, m))
        else:
            for (a, b, c), m in zip(tris, tmats):
                pa, pb, pc = verts[a], verts[b], verts[c]
                if _degenerate(pa, pb, pc):
                    continue
                fn = np.cross(pb - pa, pc - pa)
                fn = fn / np.linalg.norm(fn)
                base = len(self.v)
                for idx in (a, b, c):
                    self.v.append(tuple(verts[idx]))
                    self.n.append(tuple(fn))
                    self.uv.append(tuple(uvs[idx]))
                self.f.append((base, base + 1, base + 2, m))

    def translated(self, dx, dy, dz):
        out = Mesh()
        out.v = [(x + dx, y + dy, z + dz) for x, y, z in self.v]
        out.n, out.uv, out.f = list(self.n), list(self.uv), list(self.f)
        return out


def _degenerate(a, b, c):
    return np.linalg.norm(np.cross(b - a, c - a)) < 1e-9


BOX_FACES = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]


def box(mesh, x0, x1, y0, y1, z0, z1, mat):
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
         (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    oriented_box(mesh, v, mat)


def oriented_box(mesh, corners, mat):
    """corners: 8 pontos (base 0-3, topo 4-7). Faces orientadas pelo centroide."""
    c = np.mean(np.asarray(corners, dtype=np.float64), axis=0)
    mesh.add_part(corners, BOX_FACES, mat, smooth=False, outward=lambda p: p - c)


# ---------------------------------------------------------------------------
# Perfil da carroceria (loft de secoes transversais ao longo de Y)
# ---------------------------------------------------------------------------
def interp(y, pts):
    ys = np.array([p[0] for p in pts])
    vs = np.array([p[1] for p in pts])
    order = np.argsort(ys)
    return float(np.interp(y, ys[order], vs[order]))


FRONT, REAR = 2.30, -2.30
AXLE_F, AXLE_R = 1.38, -1.27
TRACK = 0.80          # meia bitola (centro da roda em X)
WHEEL_R = 0.345       # raio do pneu
WHEEL_W = 0.25        # largura do pneu
ARCH_R = 0.41

TOP = [(2.30, 0.66), (2.24, 0.75), (2.05, 0.81), (1.60, 0.86), (1.00, 0.92),
       (0.92, 0.95), (0.55, 1.18), (0.08, 1.40), (-0.20, 1.425), (-0.80, 1.40),
       (-1.15, 1.25), (-1.55, 1.05), (-1.95, 1.07), (-2.18, 1.07), (-2.30, 0.98)]
BELT = [(2.30, 0.60), (2.20, 0.70), (1.95, 0.77), (1.00, 0.89), (-1.60, 0.97),
        (-2.15, 0.99), (-2.30, 0.93)]
HALFW = [(2.30, 0.78), (2.20, 0.87), (2.00, 0.915), (1.70, 0.93), (-1.80, 0.93),
         (-2.15, 0.905), (-2.30, 0.84)]
BOTTOM = [(2.30, 0.27), (2.18, 0.19), (1.95, 0.17), (-1.95, 0.20), (-2.20, 0.25),
          (-2.30, 0.34)]
# fator de cabine: 0 = capo/porta-malas, 1 = teto
CABIN = [(0.95, 0.0), (0.10, 1.0), (-0.82, 1.0), (-1.52, 0.0)]


def cabin_factor(y):
    if y > 0.95 or y < -1.52:
        return 0.0
    return interp(y, CABIN)


def arch_z(y, zb):
    for ax in (AXLE_F, AXLE_R):
        dy = y - ax
        if abs(dy) < ARCH_R:
            return max(zb, WHEEL_R + 0.03 + math.sqrt(ARCH_R ** 2 - dy ** 2))
    return zb


def section(y, scale=1.0):
    """Meia secao (lado direito, X>=0) de baixo-centro ate teto-centro."""
    top = interp(y, TOP)
    belt = interp(y, BELT)
    w = interp(y, HALFW) * scale
    zb = interp(y, BOTTOM)
    za = arch_z(y, zb)
    c = cabin_factor(y)
    p = []
    p.append((0.0, zb))                                  # P0
    p.append((0.56 * scale, zb))                         # P1
    p.append((0.60 * scale, za))                         # P2  (caixa de roda)
    p.append((w * 0.975, za))                            # P3
    p.append((w, max(0.47, za + 0.05)))                  # P4  (linha de ombro inferior)
    p.append((w * 0.985, belt - 0.10))                   # P5  vinco
    p.append((w * 0.955, belt))                          # P6  linha de cintura
    x7 = (1 - c) * w * 0.80 + c * 0.66 * scale
    z7 = belt + (top - belt) * ((1 - c) * 0.75 + c * 0.93)
    p.append((x7, z7))                                   # P7  borda do teto
    x8 = (1 - c) * w * 0.42 + c * 0.42 * scale
    p.append((x8, top - 0.005))                          # P8
    p.append((0.0, top))                                 # P9
    return p


def seg_material(j, y):
    """Material do segmento j (entre Pj e Pj+1) na estacao y."""
    c = cabin_factor(y)
    if j <= 2:
        return M["black"] if j < 2 else M["black"]
    if j == 6:   # lateral da estufa: vidro lateral
        if -1.48 < y < 0.90 and c > 0.02:
            if -0.42 < y < -0.30:
                return M["black"]           # coluna B
            return M["glass"]
        return M["paint1"]
    if j in (7, 8):
        if 0.12 < y < 0.90:
            return M["glass"]               # para-brisa
        if -1.50 < y < -0.86:
            return M["glass"]               # vigia traseira
    return M["paint1"]


def body_mesh(mesh, nstations=72, scale=1.0, simple=False):
    # estacoes: mais densas perto das caixas de roda e das pontas
    ys = list(np.linspace(REAR, FRONT, nstations))
    extra = []
    for ax in (AXLE_F, AXLE_R):
        extra += list(ax + np.linspace(-ARCH_R + 0.002, ARCH_R - 0.002, 11 if not simple else 5))
    extra += [REAR + 0.03, FRONT - 0.03, 0.92, 0.10, -0.86, -1.50, -0.42, -0.30, 0.90, -1.48]
    ys = sorted(set(round(v, 4) for v in ys + extra))
    secs = [section(y, scale) for y in ys]
    npt = len(secs[0])
    # anel completo: direita (P0..P9) + esquerda espelhada (P8..P1)
    ring_idx = list(range(npt)) + list(range(npt - 2, 0, -1))
    ring_len = len(ring_idx)
    verts = []
    for y, s in zip(ys, secs):
        for k, idx in enumerate(ring_idx):
            x, z = s[idx]
            if k >= npt:
                x = -x
            verts.append((x, y, z))
    faces, mats = [], []
    for i in range(len(ys) - 1):
        ymid = 0.5 * (ys[i] + ys[i + 1])
        for k in range(ring_len):
            k2 = (k + 1) % ring_len
            a = i * ring_len + k
            b = i * ring_len + k2
            c = (i + 1) * ring_len + k2
            d = (i + 1) * ring_len + k
            j = min(ring_idx[k], ring_idx[k2])   # segmento equivalente (lado direito)
            faces.append((a, d, c, b))
            mats.append(seg_material(j, ymid))
    # tampas frontal/traseira
    n_body = len(verts)
    for end, i in (("rear", 0), ("front", len(ys) - 1)):
        ring = [i * ring_len + k for k in range(ring_len)]
        cx = 0.0
        cz = float(np.mean([verts[r][2] for r in ring]))
        verts.append((cx, ys[i], cz))
        ci = len(verts) - 1
        for k in range(ring_len):
            a, b = ring[k], ring[(k + 1) % ring_len]
            faces.append((ci, a, b) if end == "rear" else (ci, b, a))
            mats.append(M["paint1"])
    def outward(cen):
        if cen[1] > FRONT - 0.001:
            return np.array([0.0, 1.0, 0.0])
        if cen[1] < REAR + 0.001:
            return np.array([0.0, -1.0, 0.0])
        return cen - np.array([0.0, cen[1], 0.62])
    mesh.add_part(verts, faces, mats, smooth=True, outward=outward)
    return ys


def surface_top_z(x, y):
    """Altura aproximada da superficie superior da carroceria em (x, y)."""
    s = section(y)
    pts = s[4:]
    xs = [p[0] for p in pts][::-1]
    zs = [p[1] for p in pts][::-1]
    return float(np.interp(abs(x), xs, zs))


# ---------------------------------------------------------------------------
# Detalhes
# ---------------------------------------------------------------------------
def front_details(mesh):
    yf = FRONT + 0.004
    s = section(FRONT)
    # grade principal preta (X do "dynamic shield")
    box(mesh, -0.42, 0.42, FRONT - 0.03, yf + 0.012, 0.36, 0.62, M["black"])
    # colmeia do intercooler (parte inferior)
    box(mesh, -0.40, 0.40, FRONT - 0.03, yf + 0.016, 0.22, 0.34, M["intercooler"])
    # frisos cromados em "C" ao redor da grade
    for sx in (-1, 1):
        box(mesh, sx * 0.42, sx * 0.47, FRONT - 0.05, yf + 0.02, 0.24, 0.64, M["chrome"])
        oriented_box(mesh, _quad_box(
            (sx * 0.44, yf, 0.24), (sx * 0.62, yf - 0.03, 0.20), 0.025, 0.02), M["chrome"])
    # placa
    box(mesh, 0.05, 0.42, FRONT, yf + 0.03, 0.38, 0.48, M["plate"])
    # farois finos (bumerangue) acompanhando o canto da carroceria
    def front_surface_y(x):
        w_cap = interp(FRONT, HALFW) * 0.975
        if x <= w_cap:
            return FRONT
        return FRONT - (x - w_cap) / (interp(2.20, HALFW) - w_cap) * 0.10

    for sx, mat in ((-1, M["headlight_l"]), (1, M["headlight_r"])):
        n = 8
        for k in range(n):
            t0, t1 = k / n, (k + 1) / n
            pts = []
            for t in (t0, t1):
                x = 0.47 + 0.385 * t
                pts.append((x, front_surface_y(x), 0.585 + 0.075 * t ** 1.5))
            (xa, ya, za), (xb, yb, zb) = pts
            # normal para fora no plano XY
            nx, ny = (yb - ya), -(xb - xa)
            ln = math.hypot(nx, ny)
            nx, ny = -nx / ln, -ny / ln
            if ny < 0:
                nx, ny = -nx, -ny
            h = 0.05 - 0.02 * t0
            o_in, o_out = -0.01, 0.012
            c = []
            for zoff in (-h / 2, h / 2):
                for (x, y, z), off in (((xa, ya, za), o_in), ((xb, yb, zb), o_in),
                                       ((xb, yb, zb), o_out), ((xa, ya, za), o_out)):
                    c.append((sx * (x + nx * off), y + ny * off, z + zoff))
            oriented_box(mesh, c, mat)
    # splitter dianteiro
    box(mesh, -0.86, 0.86, FRONT - 0.30, FRONT + 0.06, 0.14, 0.175, M["carbon"])
    # entradas de ar laterais do para-choque
    for sx in (-1, 1):
        box(mesh, sx * 0.62 - 0.07, sx * 0.62 + 0.07, FRONT - 0.04, yf + 0.008, 0.22, 0.36, M["black"])


def _seg_box(p0, p1, h, d):
    """Caixa fina ao longo do segmento p0->p1 com altura h (Z) e profundidade d (Y)."""
    p0, p1 = np.array(p0), np.array(p1)
    c = [p0 + [0, -d, -h / 2], p1 + [0, -d, -h / 2], p1 + [0, 0, -h / 2], p0 + [0, 0, -h / 2],
         p0 + [0, -d, h / 2], p1 + [0, -d, h / 2], p1 + [0, 0, h / 2], p0 + [0, 0, h / 2]]
    if p1[0] < p0[0]:
        c = [c[1], c[0], c[3], c[2], c[5], c[4], c[7], c[6]]
    return [tuple(v) for v in c]


def _quad_box(p0, p1, h, d):
    return _seg_box(p0, p1, h, d)


def hood_details(mesh):
    # dois respiros no capo
    for sx in (-1, 1):
        x0, x1 = 0.18, 0.48
        y0, y1 = 1.55, 1.95
        corners = []
        for (x, y, dz) in ((x0, y0, 0), (x1, y0, 0), (x1, y1, 0), (x0, y1, 0),
                           (x0, y0, 1), (x1, y0, 1), (x1, y1, 1), (x0, y1, 1)):
            xx = sx * x
            z = surface_top_z(xx, y) - 0.01 + dz * 0.03
            corners.append((xx, y, z))
        if sx < 0:
            corners = [corners[1], corners[0], corners[3], corners[2],
                       corners[5], corners[4], corners[7], corners[6]]
        oriented_box(mesh, corners, M["black"])


def rear_details(mesh):
    yr = REAR - 0.004
    # lanternas horizontais finas
    for sx, mat in ((-1, M["taillight_l"]), (1, M["taillight_r"])):
        # lente vermelha + nucleo que acende (vehiclelights128)
        box(mesh, *sorted((sx * 0.30, sx * 0.81)), yr - 0.015, REAR + 0.05, 0.875, 0.955, M["redlens"])
        box(mesh, *sorted((sx * 0.70, sx * 0.81)), yr - 0.015, REAR + 0.05, 0.79, 0.875, M["redlens"])
        box(mesh, *sorted((sx * 0.36, sx * 0.78)), yr - 0.028, REAR + 0.04, 0.895, 0.935, mat)
        box(mesh, *sorted((sx * 0.72, sx * 0.78)), yr - 0.028, REAR + 0.04, 0.81, 0.895, mat)
    # faixa preta entre lanternas
    box(mesh, -0.30, 0.30, yr - 0.015, REAR + 0.05, 0.89, 0.94, M["black"])
    # placa traseira
    box(mesh, -0.26, 0.26, yr - 0.02, REAR + 0.05, 0.62, 0.75, M["plate"])
    # difusor
    box(mesh, -0.80, 0.80, REAR - 0.06, REAR + 0.30, 0.17, 0.30, M["carbon"])
    for k in range(5):
        x = -0.40 + k * 0.2
        box(mesh, x - 0.012, x + 0.012, REAR - 0.07, REAR + 0.25, 0.155, 0.30, M["black"])
    # refletores
    for sx in (-1, 1):
        box(mesh, *sorted((sx * 0.62, sx * 0.80)), REAR - 0.07, REAR + 0.02, 0.33, 0.37, M["redlens"])
    # escapamentos duplos
    for sx in (-1, 1):
        cylinder(mesh, (sx * 0.52, REAR - 0.02, 0.24), 0.045, 0.16, axis="y", mat=M["chrome"], seg=12)


def wing(mesh):
    # pilares
    for sx in (-1, 1):
        x = sx * 0.50
        zb = surface_top_z(x, -2.02) - 0.02
        box(mesh, x - 0.02, x + 0.02, -2.10, -1.96, zb, 1.33, M["black"])
    # lamina inclinada (cor da carroceria)
    def blade(z0, chord, thick, mat, xw):
        y_front, y_back = -1.95, -1.95 - chord
        corners = [(-xw, y_front, z0 - 0.015), (xw, y_front, z0 - 0.015),
                   (xw, y_back, z0 + 0.04), (-xw, y_back, z0 + 0.04),
                   (-xw, y_front, z0 - 0.015 + thick), (xw, y_front, z0 - 0.015 + thick),
                   (xw, y_back, z0 + 0.04 + thick), (-xw, y_back, z0 + 0.04 + thick)]
        oriented_box(mesh, corners, mat)
    blade(1.33, 0.30, 0.035, M["paint1"], 0.84)
    # placas laterais
    for sx in (-1, 1):
        x = sx * 0.85
        box(mesh, x - 0.012, x + 0.012, -2.27, -1.93, 1.30, 1.42, M["black"])


def wheel_wells(mesh):
    """Forro preto das caixas de roda (evita ver o fundo atraves do arco)."""
    for ax in (AXLE_F, AXLE_R):
        cz = WHEEL_R + 0.03
        for sx in (-1, 1):
            verts, faces = [], []
            n = 16
            for i in range(n + 1):
                a = math.pi * i / n
                y = ax + ARCH_R * math.cos(a)
                z = cz + ARCH_R * math.sin(a)
                verts.append((sx * 0.56, y, z))
                verts.append((sx * 0.93, y, z))
            for i in range(n):
                faces.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
            c = np.array([0.0, ax, cz])
            mesh.add_part(verts, faces, M["black"], smooth=True,
                          outward=lambda p, c=c: np.array([0.0, c[1] - p[1], c[2] - p[2]]))
            # parede interna
            inner = [(sx * 0.56, ax + ARCH_R * math.cos(math.pi * i / n),
                      cz + ARCH_R * math.sin(math.pi * i / n)) for i in range(n + 1)]
            inner.append((sx * 0.56, ax, 0.20))
            ci = len(inner) - 1
            mesh.add_part(inner, [(ci, i, i + 1) for i in range(n)], M["black"], smooth=False,
                          outward=lambda p, sx=sx: np.array([sx, 0.0, 0.0]))


def side_details(mesh):
    # saias laterais pretas
    for sx in (-1, 1):
        x_in, x_out = 0.86, 0.945
        y0, y1 = AXLE_R + ARCH_R + 0.02, AXLE_F - ARCH_R - 0.02
        xa, xb = sorted((sx * x_in, sx * x_out))
        box(mesh, xa, xb, y0, y1, 0.15, 0.25, M["carbon"])
    # retrovisores
    for sx in (-1, 1):
        y = 0.78
        xs = sorted((sx * 0.84, sx * 1.02))
        box(mesh, xs[0], xs[1], y - 0.12, y + 0.02, 1.00, 1.11, M["black"])
        box(mesh, *sorted((sx * 0.84, sx * 0.88)), y - 0.06, y + 0.0, 0.93, 1.01, M["black"])
    # respiro atras da roda dianteira
    for sx in (-1, 1):
        y0, y1 = AXLE_F - ARCH_R - 0.02, AXLE_F - ARCH_R + 0.08
        x = sx * (interp(0.9, HALFW) + 0.004)
        corners = [(x, y0 - 0.06, 0.62), (x, y0 + 0.02, 0.78)]
        xa, xb = sorted((x - 0.012 * sx, x + 0.008 * sx))
        oriented_box(mesh, [(xa, y0 - 0.02, 0.56), (xb, y0 - 0.02, 0.56), (xb, y0 + 0.02, 0.56), (xa, y0 + 0.02, 0.56),
                            (xa, y0 - 0.14, 0.76), (xb, y0 - 0.14, 0.76), (xb, y0 - 0.10, 0.76), (xa, y0 - 0.10, 0.76)], M["black"])
    # macanetas
    for sx in (-1, 1):
        for y in (0.18, -0.70):
            x = sx * (interp(y, HALFW) * 0.985 + 0.006)
            xa, xb = sorted((x - 0.01 * sx, x + 0.012 * sx))
            box(mesh, xa, xb, y - 0.13, y, 0.80, 0.83, M["paint1"])
    # tampa de combustivel (lado esquerdo)
    # (simples friso escuro)
    x = -(interp(-1.55, HALFW) * 0.985 + 0.004)
    box(mesh, x - 0.008, x + 0.002, -1.70, -1.55, 0.76, 0.86, M["black"])


def cylinder(mesh, center, radius, length, axis="x", mat=0, seg=16):
    cx, cy, cz = center
    verts, faces = [], []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        u, w = math.cos(a) * radius, math.sin(a) * radius
        for s in (-0.5, 0.5):
            if axis == "x":
                verts.append((cx + s * length, cy + u, cz + w))
            else:
                verts.append((cx + u, cy + s * length, cz + w))
    for i in range(seg):
        j = (i + 1) % seg
        faces.append((2 * i, 2 * j, 2 * j + 1, 2 * i + 1))
    c = np.array(center, dtype=np.float64)
    ax = np.array([1.0, 0, 0]) if axis == "x" else np.array([0, 1.0, 0])

    def outward(p):
        d = p - c
        return d - ax * np.dot(d, ax)
    mesh.add_part(verts, faces, mat, smooth=True, outward=outward)


# ---------------------------------------------------------------------------
# Roda (centrada na origem, eixo X, simetrica para servir dos dois lados)
# ---------------------------------------------------------------------------
def wheel_mesh():
    m = Mesh()
    seg = 28
    R, W = WHEEL_R, WHEEL_W
    rim_r = 0.245
    # perfil do pneu (x, raio)
    prof = [(-W / 2, rim_r), (-W / 2, R - 0.05), (-W / 2 + 0.03, R - 0.01), (-W / 2 + 0.07, R),
            (W / 2 - 0.07, R), (W / 2 - 0.03, R - 0.01), (W / 2, R - 0.05), (W / 2, rim_r)]
    verts, faces = [], []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        for (x, r) in prof:
            verts.append((x, r * math.cos(a), r * math.sin(a)))
    n = len(prof)
    for i in range(seg):
        i2 = (i + 1) % seg
        for k in range(n - 1):
            faces.append((i * n + k, i * n + k + 1, i2 * n + k + 1, i2 * n + k))

    def tire_out(c):
        if abs(c[0]) > W / 2 - 0.002:
            return np.array([np.sign(c[0]), 0.0, 0.0])
        return np.array([0.0, c[1], c[2]])
    m.add_part(verts, faces, M["tire"], smooth=True, outward=tire_out)

    for sx in (-1, 1):
        fx = sx * (W / 2 - 0.035)
        out = lambda p, sx=sx: np.array([sx, 0.0, 0.0])
        # cubo
        hub = [(fx, 0.06 * math.cos(2 * math.pi * i / 20), 0.06 * math.sin(2 * math.pi * i / 20))
               for i in range(20)] + [(fx + sx * 0.012, 0.0, 0.0)]
        m.add_part(hub, [(20, i, (i + 1) % 20) for i in range(20)], M["rim"], smooth=False, outward=out)
        # anel externo do aro
        rv, rf = [], []
        for i in range(seg):
            a = 2 * math.pi * i / seg
            for rr in (rim_r - 0.03, rim_r + 0.002):
                rv.append((fx, rr * math.cos(a), rr * math.sin(a)))
        for i in range(seg):
            j = (i + 1) % seg
            rf.append((2 * i, 2 * j, 2 * j + 1, 2 * i + 1))
        m.add_part(rv, rf, M["rim"], smooth=False, outward=out)
        # 10 raios finos
        for k in range(10):
            a = 2 * math.pi * k / 10
            a2 = a + 0.10
            p_in = np.array([fx, 0.06 * math.cos(a), 0.06 * math.sin(a)])
            p_out = np.array([fx, (rim_r - 0.02) * math.cos(a2), (rim_r - 0.02) * math.sin(a2)])
            d = (p_out - p_in) / np.linalg.norm(p_out - p_in)
            t = np.cross(d, [1.0, 0, 0])
            t /= np.linalg.norm(t)
            wd, th = 0.016, 0.022
            top = [p_in - t * wd, p_out - t * wd * 0.8, p_out + t * wd * 0.8, p_in + t * wd]
            bot = [p - np.array([sx * th, 0, 0]) for p in top]
            oriented_box(m, [tuple(p) for p in bot + top], M["rim"])
        # disco interno escuro (nao deixa ver atraves da roda)
        disc = [(0.0, (rim_r - 0.01) * math.cos(2 * math.pi * i / 16),
                 (rim_r - 0.01) * math.sin(2 * math.pi * i / 16)) for i in range(16)] + [(0.0, 0.0, 0.0)]
        m.add_part(disc, [(16, i, (i + 1) % 16) for i in range(16)], M["black"], smooth=False, outward=out)
        # pinca de freio
        box(m, *sorted((sx * 0.01, sx * 0.07)), -0.06, 0.06, 0.12, 0.20, M["caliper"])
    return m

# ---------------------------------------------------------------------------
# Escrita RenderWare
# ---------------------------------------------------------------------------
def chunk(ctype, data):
    return struct.pack("<III", ctype, len(data), RW_VERSION) + data


def rw_string(s):
    b = s.encode("ascii") + b"\0"
    b += b"\0" * ((4 - len(b) % 4) % 4)
    return chunk(0x2, b)


def geometry_chunk(mesh):
    nv, nt = len(mesh.v), len(mesh.f)
    assert nv < 65536, "muitos vertices numa geometria"
    used = sorted(set(f[3] for f in mesh.f))
    remap = {m: i for i, m in enumerate(used)}
    flags = 0x02 | 0x04 | 0x10 | 0x20 | 0x40   # positions, textured, normals, light, modulate
    data = struct.pack("<IIII", flags | (1 << 16), nt, nv, 1)
    for u, v in mesh.uv:
        data += struct.pack("<ff", u, v)
    for (a, b, c, m) in mesh.f:
        data += struct.pack("<HHHH", b, a, remap[m], c)
    V = np.array(mesh.v)
    center = (V.min(0) + V.max(0)) / 2
    radius = float(np.linalg.norm(V - center, axis=1).max())
    data += struct.pack("<ffffII", *center, radius, 1, 1)
    for p in mesh.v:
        data += struct.pack("<fff", *p)
    for n in mesh.n:
        data += struct.pack("<fff", *n)
    geo_struct = chunk(0x1, data)
    # lista de materiais
    ml = struct.pack("<I", len(used)) + struct.pack("<i", -1) * len(used)
    mats = b""
    for m in used:
        name, rgba, tex = MATERIALS[m]
        mstruct = struct.pack("<i4Biifff", 0, *rgba, 0, 1 if tex else 0, 1.0, 1.0, 1.0)
        body = chunk(0x1, mstruct)
        if tex:
            tstruct = chunk(0x1, struct.pack("<I", 0x1106))
            body += chunk(0x6, tstruct + rw_string(tex) + rw_string("") + chunk(0x3, b""))
        body += chunk(0x3, b"")
        mats += chunk(0x7, body)
    matlist = chunk(0x8, chunk(0x1, ml) + mats)
    # Bin Mesh PLG (lista de triangulos por material)
    bm = b""
    total = 0
    for m in used:
        idx = []
        for (a, b, c, mm) in mesh.f:
            if mm == m:
                idx += [a, b, c]
        total += len(idx)
        bm += struct.pack("<II", len(idx), remap[m]) + struct.pack("<%dI" % len(idx), *idx)
    binmesh = chunk(0x50E, struct.pack("<III", 0, len(used), total) + bm)
    return chunk(0xF, geo_struct + matlist + chunk(0x3, binmesh))


class Frame:
    def __init__(self, name, parent, pos=(0, 0, 0)):
        self.name, self.parent, self.pos = name, parent, pos


def build_collision(model_name, model_id, zshift):
    """COL3 com caixas e esferas aproximando a carroceria."""
    S = 63   # SURFACE_CAR
    boxes = [
        # (min, max, surface, piece)
        ((-0.93, REAR + 0.02, 0.16 + zshift), (0.93, FRONT - 0.02, 0.95 + zshift), S, 0),
        ((-0.74, -1.50, 0.95 + zshift), (0.74, 0.90, 1.42 + zshift), S, 0),
        ((-0.86, -2.25, 1.20 + zshift), (0.86, -1.92, 1.40 + zshift), S, 0),   # asa
    ]
    spheres = [
        ((0.0, 1.80, 0.55 + zshift), 0.55, S, 0),
        ((0.0, -1.80, 0.65 + zshift), 0.55, S, 0),
    ]
    mn = np.array([-1.03, REAR - 0.08, 0.10 + zshift])
    mx = np.array([1.03, FRONT + 0.08, 1.47 + zshift])
    cen = (mn + mx) / 2
    rad = float(np.linalg.norm(mx - cen))
    body = b""
    off_spheres = 4 + 4 + 24 + 88 - 4          # relativo ao byte 4 do arquivo
    for c, r, s, piece in spheres:
        body += struct.pack("<ffffBBBB", *c, r, s, 0, piece, 255)
    off_boxes = off_spheres + len(body)
    for a, b, s, piece in boxes:
        body += struct.pack("<ffffffBBBB", *a, *b, s, 0, piece, 255)
    header = struct.pack("<ffffffffff", *mn, *mx, *cen, rad)
    header += struct.pack("<HHHBBI", len(spheres), len(boxes), 0, 0, 0, 2)
    header += struct.pack("<IIIIII", off_spheres, off_boxes, 0, 0, 0, 0)
    header += struct.pack("<III", 0, 0, 0)
    assert len(header) == 88
    name = model_name.encode("ascii")[:21].ljust(22, b"\0")
    payload = name + struct.pack("<H", model_id) + header + body
    return b"COL3" + struct.pack("<I", len(payload)) + payload


def write_dff(path, frames, atomics, geoms, col):
    fl = struct.pack("<I", len(frames))
    for fr in frames:
        fl += struct.pack("<9f3fiI", 1, 0, 0, 0, 1, 0, 0, 0, 1, *fr.pos, fr.parent, 0)
    fexts = b""
    for fr in frames:
        fexts += chunk(0x3, chunk(0x253F2FE, fr.name.encode("ascii")))
    framelist = chunk(0xE, chunk(0x1, fl) + fexts)
    gl = chunk(0x1, struct.pack("<I", len(geoms))) + b"".join(geometry_chunk(g) for g in geoms)
    geomlist = chunk(0x1A, gl)
    atoms = b""
    for fi, gi in atomics:
        atoms += chunk(0x14, chunk(0x1, struct.pack("<IIII", fi, gi, 5, 0)) + chunk(0x3, b""))
    clump_struct = chunk(0x1, struct.pack("<III", len(atomics), 0, 0))
    ext = chunk(0x3, chunk(0x253F2FA, col))
    data = chunk(0x10, clump_struct + framelist + geomlist + atoms + ext)
    with open(path, "wb") as f:
        f.write(data)


def write_txd(path):
    """TXD D3D9 com uma textura 8x8 neutra (o modelo nao depende dela)."""
    w = h = 8
    pixels = bytes([200, 200, 200, 255]) * (w * h)   # BGRA
    name = b"evo11_dummy".ljust(32, b"\0")
    mask = b"".ljust(32, b"\0")
    st = struct.pack("<IBBH", 9, 6, 0x11, 0) + name + mask
    st += struct.pack("<II", 0x0500, 21)             # FORMAT_8888, D3DFMT_A8R8G8B8
    st += struct.pack("<HHBBBB", w, h, 32, 1, 4, 0)
    st += struct.pack("<I", len(pixels)) + pixels
    tex = chunk(0x15, chunk(0x1, st) + chunk(0x3, b""))
    txd = chunk(0x16, chunk(0x1, struct.pack("<HH", 1, 2)) + tex + chunk(0x3, b""))
    with open(path, "wb") as f:
        f.write(txd)


def write_obj(path, parts):
    lines = ["# gerado por build_evo11.py", "mtllib " + os.path.splitext(os.path.basename(path))[0] + ".mtl"]
    mtl = []
    for name, rgba, _ in MATERIALS:
        mtl += ["newmtl " + name, "Kd %.3f %.3f %.3f" % tuple(c / 255 for c in rgba[:3]),
                "d %.3f" % (rgba[3] / 255), ""]
    off = 1
    for pname, mesh in parts:
        lines.append("o " + pname)
        for v in mesh.v:
            lines.append("v %.5f %.5f %.5f" % (v[0], v[2], -v[1]))   # Y-up para Blender
        for n in mesh.n:
            lines.append("vn %.5f %.5f %.5f" % (n[0], n[2], -n[1]))
        cur = None
        for (a, b, c, m) in mesh.f:
            if m != cur:
                lines.append("usemtl " + MATERIALS[m][0])
                cur = m
            lines.append("f %d//%d %d//%d %d//%d" % (a + off, a + off, b + off, b + off, c + off, c + off))
        off += len(mesh.v)
    with open(path, "w") as f:
        f.write("\n".join(lines) + "\n")
    with open(os.path.splitext(path)[0] + ".mtl", "w") as f:
        f.write("\n".join(mtl) + "\n")


# ---------------------------------------------------------------------------
def main():
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "build")
    os.makedirs(out, exist_ok=True)
    ZS = -0.62   # desloca para a origem ficar perto do centro do carro

    chassis = Mesh()
    body_mesh(chassis)
    front_details(chassis)
    hood_details(chassis)
    rear_details(chassis)
    wing(chassis)
    side_details(chassis)
    wheel_wells(chassis)
    chassis = chassis.translated(0, 0, ZS)

    vlo = Mesh()
    body_mesh(vlo, nstations=18, simple=True)
    box(vlo, -0.84, 0.84, -2.26, -1.93, 1.31, 1.36, M["paint1"])
    vlo = vlo.translated(0, 0, ZS)

    wheel = wheel_mesh()

    wz = WHEEL_R + ZS
    frames = [Frame("evo11", -1)]

    def add(name, parent, pos=(0, 0, 0)):
        frames.append(Frame(name, parent, pos))
        return len(frames) - 1

    ch_d = add("chassis_dummy", 0)
    ch = add("chassis", ch_d)
    ch_vlo = add("chassis_vlo", ch_d)
    wrf = add("wheel_rf_dummy", 0, (TRACK, AXLE_F, wz))
    wrf_w = add("wheel", wrf)
    add("wheel_rm_dummy", 0, (TRACK, 0.0, wz))
    add("wheel_rb_dummy", 0, (TRACK, AXLE_R, wz))
    wlf = add("wheel_lf_dummy", 0, (-TRACK, AXLE_F, wz))
    wlf_w = add("wheel", wlf)
    add("wheel_lm_dummy", 0, (-TRACK, 0.0, wz))
    add("wheel_lb_dummy", 0, (-TRACK, AXLE_R, wz))
    for nm, pos in (("door_rf_dummy", (0.90, 1.05, 0.30 + ZS)),
                    ("door_rr_dummy", (0.90, -0.30, 0.30 + ZS)),
                    ("door_lf_dummy", (-0.90, 1.05, 0.30 + ZS)),
                    ("door_lr_dummy", (-0.90, -0.30, 0.30 + ZS)),
                    ("bump_front_dummy", (0.0, 2.20, 0.40 + ZS)),
                    ("bump_rear_dummy", (0.0, -2.20, 0.45 + ZS)),
                    ("wing_rf_dummy", (0.85, 1.80, 0.75 + ZS)),
                    ("wing_lf_dummy", (-0.85, 1.80, 0.75 + ZS)),
                    ("bonnet_dummy", (0.0, 1.00, 0.92 + ZS)),
                    ("boot_dummy", (0.0, -1.55, 1.05 + ZS)),
                    ("windscreen_dummy", (0.0, 0.92, 0.95 + ZS))):
        add(nm, ch_d, pos)
    for nm, pos in (("ped_frontseat", (0.40, -0.10, 0.60 + ZS)),
                    ("ped_backseat", (0.40, -0.95, 0.62 + ZS)),
                    ("headlights", (0.62, 2.20, 0.69 + ZS)),
                    ("taillights", (0.62, -2.30, 0.91 + ZS)),
                    ("exhaust", (0.52, -2.36, 0.24 + ZS)),
                    ("engine", (0.0, 1.65, 0.65 + ZS)),
                    ("petrolcap", (-0.93, -1.62, 0.81 + ZS)),
                    ("hookup", (0.0, -2.40, 0.40 + ZS)),
                    ("ped_arm", (-0.35, 0.10, 0.85 + ZS))):
        add(nm, ch_d, pos)

    geoms = [chassis, vlo, wheel, wheel]
    atomics = [(ch, 0), (ch_vlo, 1), (wrf_w, 2), (wlf_w, 3)]
    col = build_collision("evo11", 0, ZS)
    write_dff(os.path.join(out, "evo11.dff"), frames, atomics, geoms, col)
    write_txd(os.path.join(out, "evo11.txd"))
    parts = [("chassis", chassis)]
    for nm, (x, y) in (("wheel_rf", (TRACK, AXLE_F)), ("wheel_lf", (-TRACK, AXLE_F)),
                       ("wheel_rb", (TRACK, AXLE_R)), ("wheel_lb", (-TRACK, AXLE_R))):
        parts.append((nm, wheel.translated(x, y, wz)))
    write_obj(os.path.join(out, "evo11.obj"), parts)
    print("chassis: %d verts, %d tris" % (len(chassis.v), len(chassis.f)))
    print("chassis_vlo: %d verts, %d tris" % (len(vlo.v), len(vlo.f)))
    print("wheel: %d verts, %d tris" % (len(wheel.v), len(wheel.f)))
    print("ok ->", os.path.normpath(out))


if __name__ == "__main__":
    main()

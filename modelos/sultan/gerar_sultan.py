#!/usr/bin/env python3
"""
Gera sultan.dff: sedã esportivo de 4 portas (design próprio) para substituir
o Sultan (ID 560) do GTA San Andreas.

- RenderWare 3.6.0.3 (0x1803FFFF), formato PC do GTA SA
- Sem texturas (só cores de material); o sultan.txd original pode ficar como está
- Pintura: cor primária (60,255,0) na carroceria, secundária (255,0,175) nas saias
  laterais e no aerofólio
- Peças separadas com estado _ok e _dam: 4 portas, capô, porta-malas,
  para-choques e para-brisa
- Pontos de tuning (ug_*) para as peças da Wheel Arch Angels
- Colisão COL3 embutida: esferas (seguram o carro no chão do mundo),
  caixas e malha simplificada da carroceria

A carroceria é um "loft": seções transversais calculadas ao longo do comprimento
(Y), recortadas depois em peças pelas linhas de porta, capô etc.

Uso:  python3 gerar_sultan.py [nome_do_modelo]    (padrão: sultan)
"""
import math, struct, sys

NAME = sys.argv[1] if len(sys.argv) > 1 else "sultan"
RW = 0x1803FFFF

# ======================================================================
# Cores (como devem aparecer no jogo; ver GANHO_LUZ)
# ======================================================================
MATS = {
    "pintura1": (60, 255, 0, 255),     # cor primária do veículo
    "pintura2": (255, 0, 175, 255),    # cor secundária
    "vidro":    (40, 48, 56, 150),     # vidro fumê (transparente)
    "farol":    (235, 235, 225, 255),
    "lanterna": (190, 16, 16, 255),
    "pisca":    (240, 130, 0, 255),
    "preto":    (24, 24, 26, 255),     # frisos, grade, colunas
    "baixo":    (34, 34, 36, 255),     # assoalho, caixa de roda
    "interior": (58, 56, 54, 255),
    "banco":    (40, 40, 44, 255),
    "teto":     (120, 116, 108, 255),  # forro do teto
    "cromo":    (200, 200, 205, 255),
    "placa":    (225, 225, 225, 255),
    "pneu":     (30, 30, 30, 255),
    "aro":      (170, 172, 178, 255),
    "disco":    (95, 95, 98, 255),
    "vidro_vlo": (30, 34, 40, 255),    # vidro opaco da versão de longe
}
# A luz de veículo do SA quase dobra a cor do material; cinza claro vira branco.
# Divide as cores fixas por esse ganho (as de pintura o jogo troca pela cor do carro).
GANHO_LUZ = 2.0
PINTURA = {"pintura1", "pintura2"}

def mat_rgba(name):
    r, g, b, a = MATS[name]
    if name in PINTURA:
        return (r, g, b, a)
    return tuple(int(round(c / GANHO_LUZ)) for c in (r, g, b)) + (a,)

# ======================================================================
# Vetores
# ======================================================================
def add(a, b): return (a[0]+b[0], a[1]+b[1], a[2]+b[2])
def sub(a, b): return (a[0]-b[0], a[1]-b[1], a[2]-b[2])
def mul(a, s): return (a[0]*s, a[1]*s, a[2]*s)
def dot(a, b): return a[0]*b[0] + a[1]*b[1] + a[2]*b[2]
def cross(a, b): return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])
def length(a): return math.sqrt(dot(a, a))
def norm(a):
    l = length(a) or 1.0
    return (a[0]/l, a[1]/l, a[2]/l)
def clamp(t, a=0.0, b=1.0): return max(a, min(b, t))

# ======================================================================
# Malha simples: cada peça é uma Mesh com vértices no espaço do seu frame
# ======================================================================
class Mesh:
    def __init__(self):
        self.mats = []
        self.v, self.n, self.t = [], [], []
        self._idx = {}

    def vert(self, p, n):
        """reaproveita vértices iguais (posição + normal)"""
        key = (round(p[0], 5), round(p[1], 5), round(p[2], 5),
               round(n[0], 3), round(n[1], 3), round(n[2], 3))
        i = self._idx.get(key)
        if i is None:
            i = len(self.v); self._idx[key] = i
            self.v.append(p); self.n.append(n)
        return i

    def mat(self, name):
        if name not in self.mats:
            self.mats.append(name)
        return self.mats.index(name)

    def add_tri(self, pa, pb, pc, na, nb, nc, matname):
        if length(cross(sub(pb, pa), sub(pc, pa))) < 1e-9:
            return
        m = self.mat(matname)
        self.t.append((self.vert(pa, na), self.vert(pb, nb), self.vert(pc, nc), m))

    def add_quad_flat(self, a, b, c, d, matname):
        n = norm(cross(sub(b, a), sub(c, a)))
        if length(cross(sub(b, a), sub(c, a))) < 1e-9:
            n = norm(cross(sub(c, a), sub(d, a)))
        self.add_tri(a, b, c, n, n, n, matname)
        self.add_tri(a, c, d, n, n, n, matname)

    def box(self, x0, y0, z0, x1, y1, z1, matname):
        x0, x1 = sorted((x0, x1)); y0, y1 = sorted((y0, y1)); z0, z1 = sorted((z0, z1))
        P = lambda x, y, z: ((x0, x1)[x], (y0, y1)[y], (z0, z1)[z])
        for f in ((P(1,0,0), P(1,1,0), P(1,1,1), P(1,0,1)), (P(0,1,0), P(0,0,0), P(0,0,1), P(0,1,1)),
                  (P(1,1,0), P(0,1,0), P(0,1,1), P(1,1,1)), (P(0,0,0), P(1,0,0), P(1,0,1), P(0,0,1)),
                  (P(0,0,1), P(1,0,1), P(1,1,1), P(0,1,1)), (P(0,1,0), P(1,1,0), P(1,0,0), P(0,0,0))):
            self.add_quad_flat(*f, matname)

    def oriented_box(self, center, ax, ay, az, matname):
        """caixa com eixos arbitrários (meias-dimensões já embutidas em ax, ay, az)"""
        c = center
        def P(i, j, k): return add(add(add(c, mul(ax, i)), mul(ay, j)), mul(az, k))
        quads = [((1,-1,-1),(1,1,-1),(1,1,1),(1,-1,1)), ((-1,1,-1),(-1,-1,-1),(-1,-1,1),(-1,1,1)),
                 ((1,1,-1),(-1,1,-1),(-1,1,1),(1,1,1)), ((-1,-1,-1),(1,-1,-1),(1,-1,1),(-1,-1,1)),
                 ((-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)), ((-1,1,-1),(1,1,-1),(1,-1,-1),(-1,-1,-1))]
        flip = dot(cross(ax, ay), az) < 0
        for q in quads:
            pts = [P(*s) for s in q]
            if flip: pts = pts[::-1]
            self.add_quad_flat(*pts, matname)

    def lathe_x(self, profile, seg, matname, cx=0.0, cy=0.0, cz=0.0, smooth=True):
        """superfície de revolução em torno do eixo X. profile: [(x, r), ...]"""
        for k in range(seg):
            a0, a1 = 2 * math.pi * k / seg, 2 * math.pi * (k + 1) / seg
            for (x0, r0), (x1, r1) in zip(profile, profile[1:]):
                def P(x, r, a): return (cx + x, cy + r * math.cos(a), cz + r * math.sin(a))
                pa, pb, pc, pd = P(x0, r0, a0), P(x1, r1, a0), P(x1, r1, a1), P(x0, r0, a1)
                # normal: perpendicular à geratriz, apontando para fora da revolução
                dx, dr = x1 - x0, r1 - r0
                nx, nr = dr, -dx                       # gira a geratriz 90 graus
                l = math.hypot(nx, nr) or 1
                nx, nr = nx / l, nr / l
                def N(a): return (nx, nr * math.cos(a), nr * math.sin(a))
                if not smooth:
                    n = norm(cross(sub(pb, pa), sub(pc, pa)))
                    na = nb = nc = nd = n
                else:
                    na, nb, nc, nd = N(a0), N(a0), N(a1), N(a1)
                # orientação: a face deve concordar com a normal
                fn = cross(sub(pb, pa), sub(pc, pa))
                if dot(fn, add(na, nc)) < 0:
                    pa, pb, pc, pd = pa, pd, pc, pb
                    na, nb, nc, nd = na, nd, nc, nb
                self.add_tri(pa, pb, pc, na, nb, nc, matname)
                self.add_tri(pa, pc, pd, na, nc, nd, matname)

    def translated(self, off):
        m = Mesh(); m.mats = list(self.mats)
        m.v = [sub(p, off) for p in self.v]; m.n = list(self.n); m.t = list(self.t)
        return m

# ======================================================================
# Dimensões (m). X = direita, Y = frente, Z = cima. Origem no centro.
# ======================================================================
L = 2.22                     # meio comprimento (4,44 m)
WMAX = 0.89                  # meia largura (1,78 m)
AX_F, AX_R = 1.34, -1.30     # eixos (entre-eixos 2,64 m)
WH_R, WH_W = 0.33, 0.22      # roda 0,66 m de diâmetro
WH_X = 0.755
WH_Z = -0.31
GROUND = WH_Z - WH_R         # chão em z = -0.64
ARCH_R = 0.40                # raio da caixa de roda

# cortes (Y) das peças
BONNET_Y = (0.80, 1.98)
WSCREEN_Y = (0.06, 0.76)
ROOF_Y = (-0.97, 0.06)
RWIN_Y = (-1.52, -0.97)
BOOT_Y = (-2.02, -1.58)
FDOOR_Y = (-0.26, 0.80)
RDOOR_Y = (-1.10, -0.32)
BUMP_F_Y, BUMP_F_Z = 1.72, 0.05
BUMP_R_Y, BUMP_R_Z = -1.70, 0.14

def curve(y, pts, ease=0.45):
    """interpola z(y) por pontos de controle, com suavização nas pontas"""
    pts = sorted(pts)
    if y <= pts[0][0]: return pts[0][1]
    if y >= pts[-1][0]: return pts[-1][1]
    for (y0, z0), (y1, z1) in zip(pts, pts[1:]):
        if y0 <= y <= y1:
            t = (y - y0) / (y1 - y0)
            s = t * t * (3 - 2 * t)
            t = (1 - ease) * t + ease * s
            return z0 + (z1 - z0) * t

Z_TOP = [(2.22, 0.02), (2.14, 0.08), (1.98, 0.12), (0.78, 0.25), (0.06, 0.78),
         (-0.97, 0.76), (-1.55, 0.37), (-2.02, 0.33), (-2.16, 0.28), (-2.22, 0.16)]
Z_BELT = [(2.22, 0.06), (0.78, 0.20), (-1.6, 0.27), (-2.22, 0.22)]
Z_BOT = [(2.22, -0.28), (2.02, -0.40), (1.72, -0.44), (-1.80, -0.44), (-2.05, -0.40), (-2.22, -0.27)]

def z_top(y): return curve(y, Z_TOP)
def z_belt(y): return min(curve(y, Z_BELT), z_top(y) - 0.05)
def z_bot(y): return curve(y, Z_BOT)

def width(y):
    t = min(abs(y) / L, 1.0)
    return WMAX * (1 - t ** 8) ** (1 / 8)

N_UP = 12           # segmentos da curva superior
SE_N = 3.4          # expoente da superelipse (maior = mais quadrado)

def section(y):
    """pontos (x, z) do lado direito, de baixo-centro até topo-centro"""
    W = max(width(y), 1e-4)
    zb, zbelt, zt = z_bot(y), z_belt(y), z_top(y)
    zmid = zb + 0.55 * (zbelt - zb)
    lower = [(0.0, zb), (0.60 * W, zb), (0.92 * W, zb + 0.015), (0.98 * W, zb + 0.10),
             (1.00 * W, zmid), (0.99 * W, zbelt - 0.4 * (zbelt - zmid)), (0.965 * W, zbelt)]
    xs, h = 0.965 * W, zt - zbelt
    tumble = 0.20 * clamp((h - 0.12) / 0.25)
    upper = []
    for k in range(1, N_UP + 1):
        th = (math.pi / 2) * k / N_UP
        c, s = math.cos(th) ** (2 / SE_N), math.sin(th) ** (2 / SE_N)
        if k == N_UP: c = 0.0
        upper.append((xs * c * (1 - tumble * s), zbelt + h * s))
    pts = lower + upper
    # caixa de roda: empurra a parte de baixo da lateral para cima do arco
    for axle in (AX_F, AX_R):
        dy = y - axle
        if abs(dy) < ARCH_R:
            za = WH_Z + math.sqrt(ARCH_R ** 2 - dy ** 2)
            for i in range(2, 6):
                x, z = pts[i]
                if z < za:
                    pts[i] = (x, za)
    return pts

N_LOW = 6           # segmentos inferiores (0..5), superiores 6..17

# estações ao longo de Y: densas nas pontas, com todos os cortes incluídos
def stations():
    ys = set()
    n = 64
    for i in range(n + 1):
        u = -1 + 2 * i / n
        ys.add(round(L * math.sin(u * math.pi / 2), 4))
    for e in (0.985, 0.995, 0.999):
        ys.add(round(L * e, 4)); ys.add(round(-L * e, 4))
    for rng_ in (BONNET_Y, WSCREEN_Y, ROOF_Y, RWIN_Y, BOOT_Y, FDOOR_Y, RDOOR_Y):
        ys.update(rng_)
    ys.update((BUMP_F_Y, BUMP_R_Y))
    for axle in (AX_F, AX_R):
        for k in range(-8, 9):
            ys.add(round(axle + ARCH_R * k / 8, 4))
    ys = sorted(ys)
    out = [ys[0]]
    for y in ys[1:]:
        if y - out[-1] > 0.004: out.append(y)
    return out

YS = stations()
GRID = [[(x, y, z) for (x, z) in section(y)] for y in YS]      # lado direito
NI, NP = len(YS), len(GRID[0])

# normais suaves por vértice da grade
def grid_normals():
    acc = [[(0.0, 0.0, 0.0)] * NP for _ in range(NI)]
    for i in range(NI - 1):
        for p in range(NP - 1):
            a, b, c, d = GRID[i][p], GRID[i + 1][p], GRID[i + 1][p + 1], GRID[i][p + 1]
            n = add(cross(sub(b, a), sub(c, a)), cross(sub(c, a), sub(d, a)))
            for (ii, pp) in ((i, p), (i + 1, p), (i + 1, p + 1), (i, p + 1)):
                acc[ii][pp] = add(acc[ii][pp], n)
    out = []
    for i in range(NI):
        row = []
        for p in range(NP):
            n = acc[i][p]
            if p == NP - 1: n = (0.0, n[1], n[2])     # topo central: sem componente x
            if p == 0: n = (0.0, n[1], n[2])
            row.append(norm(n) if length(n) > 1e-12 else (0, 0, 1))
        out.append(row)
    return out

GN = grid_normals()

# ======================================================================
# Classificação de cada face da carroceria: (peça, material)
# ======================================================================
def in_rng(y, r): return r[0] < y < r[1]

def classify(i, p):
    y0, y1 = YS[i], YS[i + 1]
    yc = (y0 + y1) / 2
    a, c = GRID[i][p], GRID[i + 1][p + 1]
    xc, zc = (a[0] + c[0]) / 2, (a[2] + c[2]) / 2
    W = width(yc)
    belt = z_belt(yc)
    lower = p < N_LOW
    k = p - N_LOW
    arch = any(abs(yc - ax) < ARCH_R and zc < WH_Z + ARCH_R + 0.01 for ax in (AX_F, AX_R))

    # para-choques
    if yc > BUMP_F_Y and zc < BUMP_F_Z and (lower or zc < BUMP_F_Z):
        if p <= 1: return "bump_front", "baixo"
        if abs(xc) < 0.50 and -0.27 < zc < -0.06 and yc > 2.05: return "bump_front", "preto"   # entrada de ar
        if 0.56 < abs(xc) < 0.74 and -0.24 < zc < -0.12 and yc > 2.0: return "bump_front", "farol"  # milha
        return "bump_front", "pintura1"
    if yc < BUMP_R_Y and zc < BUMP_R_Z:
        if p <= 1: return "bump_rear", "baixo"
        if zc < -0.27 and yc < -2.05: return "bump_rear", "preto"                           # difusor
        if 0.66 < abs(xc) and -0.10 < zc < -0.02 and yc < -2.0: return "bump_rear", "lanterna"  # refletor
        return "bump_rear", "pintura1"

    if lower:
        if p <= 1: return "chassis", "baixo"
        if p == 2: return "chassis", ("baixo" if arch else "pintura2")       # saia lateral
        if arch and p <= 3 and zc < WH_Z + 0.05: return "chassis", "baixo"
        for door, r in (("door_rf", FDOOR_Y), ("door_rr", RDOOR_Y)):
            if in_rng(yc, r): return door, "pintura1"
        # faixa de faróis e lanternas (frente/traseira, acima dos para-choques)
        if yc > 1.98:
            return "chassis", ("farol" if 0.40 < abs(xc) < 0.86 and zc > 0.04 else "preto")
        if yc < -2.02 and 0.12 < zc < 0.30:
            if 0.40 < abs(xc) < 0.87: return "chassis", "lanterna"
            return "chassis", "preto"
        return "chassis", "pintura1"

    # ---- parte superior ----
    if yc > 1.98:
        return "chassis", ("farol" if 0.40 < abs(xc) < 0.86 else "preto")
    if yc < -2.02:
        if 0.12 < zc < 0.30 and 0.40 < abs(xc) < 0.87: return "chassis", "lanterna"
        return "chassis", "pintura1"
    if in_rng(yc, BONNET_Y) and k >= 1: return "bonnet", "pintura1"
    if in_rng(yc, BOOT_Y) and k >= 1: return "boot", "pintura1"
    # portas: tira do ombro (k=0) e vidro lateral (k 1..4)
    for door, r in (("door_rf", FDOOR_Y), ("door_rr", RDOOR_Y)):
        if in_rng(yc, r) and k <= 4:
            if k == 0: return door, "pintura1"
            edge = min(yc - r[0], r[1] - yc) < 0.045
            if zc > belt + 0.015 and not edge: return door, "vidro"
            return door, "preto"
    if k <= 4 and (in_rng(yc, (FDOOR_Y[0] - 0.07, FDOOR_Y[0])) ):     # coluna B
        return "chassis", ("pintura1" if k == 0 else "preto")
    if in_rng(yc, WSCREEN_Y) and k >= 7: return "windscreen", "vidro"
    if in_rng(yc, WSCREEN_Y) and k in (5, 6): return "chassis", "preto"   # coluna A
    if in_rng(yc, RWIN_Y) and k >= 7: return "chassis", "vidro"
    return "chassis", "pintura1"

# ======================================================================
# Monta as peças da carroceria (com espelhamento esquerdo/direito)
# ======================================================================
parts = {}      # nome -> Mesh (em coordenadas do mundo, convertidas depois)
def part(name):
    if name not in parts:
        parts[name] = Mesh()
    return parts[name]

def mirror_name(name):
    return name.replace("_rf", "_lf").replace("_rr", "_lr")

INNER = {"chassis": "interior", "door_rf": "interior", "door_rr": "interior", "door_lf": "interior",
         "door_lr": "interior", "bonnet": "baixo", "boot": "baixo", "bump_front": "baixo",
         "bump_rear": "baixo"}

for i in range(NI - 1):
    for p in range(NP - 1):
        pname, mname = classify(i, p)
        quad = [(i, p), (i + 1, p), (i + 1, p + 1), (i, p + 1)]
        for side in (1, -1):
            name = pname if side > 0 else mirror_name(pname)
            m = part(name)
            P = [GRID[a][b] for a, b in quad]
            Nn = [GN[a][b] for a, b in quad]
            if side < 0:
                P = [(-x, y, z) for x, y, z in P][::-1]
                Nn = [(-x, y, z) for x, y, z in Nn][::-1]
            m.add_tri(P[0], P[1], P[2], Nn[0], Nn[1], Nn[2], mname)
            m.add_tri(P[0], P[2], P[3], Nn[0], Nn[2], Nn[3], mname)
            # face interna (forro / lado de dentro das peças)
            if mname != "vidro" and name in INNER:
                inner_mat = INNER[name]
                if name == "chassis" and p >= N_LOW + 5:
                    inner_mat = "teto"
                Q = [sub(pt, mul(n, 0.012)) for pt, n in zip(P, Nn)]
                M = [mul(n, -1) for n in Nn]
                m.add_tri(Q[0], Q[2], Q[1], M[0], M[2], M[1], inner_mat)
                m.add_tri(Q[0], Q[3], Q[2], M[0], M[3], M[2], inner_mat)

# ---- detalhes ----
C = part("chassis")
# interior: assoalho, painel, bancos, volante, console
C.box(-0.72, -1.55, -0.33, 0.72, 0.80, -0.30, "interior")                  # assoalho
C.box(-0.80, 0.50, -0.05, 0.80, 0.80, 0.16, "interior")                    # painel
C.box(-0.80, 0.45, 0.10, 0.80, 0.62, 0.18, "preto")                        # topo do painel
C.box(-0.10, -0.40, -0.30, 0.10, 0.55, -0.08, "interior")                  # console
C.box(-0.03, 0.05, -0.08, 0.03, 0.10, 0.02, "preto")                       # câmbio
for sx in (-1, 1):                                                         # bancos dianteiros
    x = sx * 0.38
    C.box(x - 0.24, -0.30, -0.30, x + 0.24, 0.20, -0.14, "banco")
    C.oriented_box((x, -0.37, 0.15), (0.24, 0, 0), (0, 0.07, -0.02), (0, 0.06, 0.30), "banco")
    C.box(x - 0.13, -0.47, 0.44, x + 0.13, -0.33, 0.58, "banco")           # encosto de cabeça
C.box(-0.72, -1.25, -0.30, 0.72, -0.75, -0.12, "banco")                    # banco traseiro
C.oriented_box((0, -1.30, 0.15), (0.72, 0, 0), (0, 0.07, -0.03), (0, 0.07, 0.28), "banco")
# volante (motorista à esquerda)
SW = (-0.38, 0.40, 0.16)
for k in range(12):
    a0, a1 = 2 * math.pi * k / 12, 2 * math.pi * (k + 1) / 12
    r = 0.17
    p0 = (SW[0] + r * math.cos(a0), SW[1] + 0.06 * math.sin(a0), SW[2] + r * math.sin(a0) * 0.95)
    p1 = (SW[0] + r * math.cos(a1), SW[1] + 0.06 * math.sin(a1), SW[2] + r * math.sin(a1) * 0.95)
    mid = mul(add(p0, p1), 0.5); d = sub(p1, p0)
    C.oriented_box(mid, mul(norm(d), length(d) / 2 + 0.005), (0, 0.02, 0), (0, 0, 0.018), "preto")
C.oriented_box(SW, (0.15, 0, 0), (0, 0.015, 0), (0, 0, 0.02), "preto")
C.oriented_box(add(SW, (0, 0.10, -0.05)), (0.03, 0, 0), (0, 0.11, 0), (0, 0, 0.03), "preto")
# placa traseira fica no para-choque; grade frontal com frisos cromados
for z in (0.06, 0.09):
    C.box(-0.36, 2.195, z, 0.36, 2.21, z + 0.012, "cromo")

BR = part("bump_rear")
BR.box(-0.26, -2.236, -0.13, 0.26, -2.222, 0.0, "placa")
BR.box(-0.27, -2.226, -0.14, 0.27, -2.216, 0.01, "preto")

BF = part("bump_front")
BF.box(-0.24, 2.222, -0.20, 0.24, 2.236, -0.09, "placa")

# capô: entrada de ar
BN = part("bonnet")
zb_ = z_top(1.30) + 0.005
BN.box(-0.22, 1.10, zb_, 0.22, 1.42, zb_ + 0.035, "pintura1")
BN.box(-0.18, 1.395, zb_ + 0.002, 0.18, 1.425, zb_ + 0.03, "preto")

# porta-malas: aerofólio (cor secundária)
BT = part("boot")
zs = z_top(-1.92)
for sx in (-1, 1):
    BT.box(sx * 0.55 - 0.03, -1.98, zs - 0.01, sx * 0.55 + 0.03, -1.86, zs + 0.11, "preto")
BT.oriented_box((0, -1.95, zs + 0.13), (0.74, 0, 0), (0, 0.13, 0.02), (0, -0.004, 0.018), "pintura2")
for sx in (-1, 1):
    BT.box(sx * 0.74, -2.06, zs + 0.06, sx * 0.755, -1.84, zs + 0.17, "pintura2")

# portas: retrovisores e maçanetas
for door, sx in (("door_rf", 1), ("door_lf", -1)):
    D = part(door)
    yb, zb2 = 0.62, z_belt(0.62)
    xw = sx * width(0.62) * 0.95
    D.box(xw, yb - 0.04, zb2 + 0.02, xw + sx * 0.07, yb + 0.02, zb2 + 0.05, "preto")      # braço
    D.box(xw + sx * 0.05, yb - 0.06, zb2 + 0.02, xw + sx * 0.17, yb + 0.03, zb2 + 0.13, "pintura1")
    D.box(xw + sx * 0.06, yb - 0.065, zb2 + 0.03, xw + sx * 0.16, yb - 0.06, zb2 + 0.12, "cromo")
for door, sx, yh in (("door_rf", 1, -0.10), ("door_lf", -1, -0.10), ("door_rr", 1, -0.95), ("door_lr", -1, -0.95)):
    D = part(door)
    zh = z_belt(yh) - 0.07
    xw = sx * (width(yh) * 0.995)
    D.box(xw, yh - 0.07, zh - 0.015, xw + sx * 0.012, yh + 0.07, zh + 0.015, "preto")

# versão simplificada para longe (chassis_vlo): carroceria grossa, sem interior
VLO = Mesh()
def build_vlo():
    ys = [YS[0]] + [y for y in YS if abs(y) < L][::4] + [YS[-1]]
    ys = sorted(set(ys))
    idx = [0, 2, 3, 4, 6, 6 + 2, 6 + 4, 6 + 6, 6 + 9, 6 + 12]
    rows = [[(section(y)[j][0], y, section(y)[j][1]) for j in idx] for y in ys]
    for i in range(len(rows) - 1):
        yc = (ys[i] + ys[i + 1]) / 2
        for j in range(len(idx) - 1):
            k = idx[j] - N_LOW
            glass = 1 <= k <= 4 and ROOF_Y[0] - 0.5 < yc < WSCREEN_Y[1] or \
                    k >= 6 and (in_rng(yc, WSCREEN_Y) or in_rng(yc, RWIN_Y))
            mname = "vidro_vlo" if glass else ("baixo" if idx[j] < 2 else "pintura1")
            for sx in (1, -1):
                a, b, c, d = rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]
                if sx < 0:
                    a, b, c, d = [(-p[0], p[1], p[2]) for p in (d, c, b, a)]
                VLO.add_quad_flat(a, b, c, d, mname)
build_vlo()

# escapamento duplo (peça exhaust_ok): tubos ao longo de Y
EX_POS = (0.42, -2.18, -0.37)
EX = Mesh()
for dx in (-0.06, 0.06):
    m = Mesh()
    m.lathe_x([(-0.09, 0.0), (-0.09, 0.040), (0.09, 0.040), (0.09, 0.030), (0.06, 0.030), (0.06, 0.0)],
              12, "cromo")
    base = len(EX.v)
    EX.v += [(v[1] + dx, v[0], v[2]) for v in m.v]      # troca X <-> Y
    EX.n += [(n[1], n[0], n[2]) for n in m.n]
    EX.mats = ["cromo"]
    EX.t += [(base + a_, base + c_, base + b_, 0) for a_, b_, c_, _ in m.t]   # a troca espelha: inverte a ordem

# ======================================================================
# Roda (frame "wheel", em wheel_rf_dummy; o jogo espelha para a esquerda)
# ======================================================================
WHEEL = Mesh()
hw = WH_W / 2
R, RR = WH_R, 0.228          # raio do pneu, raio do aro
tire = [(-hw + 0.02, RR - 0.005), (-hw, RR + 0.03), (-hw - 0.004, R - 0.05), (-hw + 0.012, R - 0.012),
        (-hw + 0.04, R), (hw - 0.04, R), (hw - 0.012, R - 0.012), (hw + 0.004, R - 0.05),
        (hw, RR + 0.03), (hw - 0.02, RR - 0.005)]
WHEEL.lathe_x(tire, 24, "pneu")
# aro: barril interno e face externa
WHEEL.lathe_x([(hw - 0.02, RR - 0.005), (hw - 0.01, RR - 0.012), (-hw + 0.02, RR - 0.012)][::-1], 24, "aro")
WHEEL.lathe_x([(hw - 0.012, RR - 0.012), (hw - 0.03, RR - 0.03), (hw - 0.03, RR - 0.04)], 24, "aro")
# raios (5 duplos) da borda até o cubo
for k in range(5):
    for off in (-0.13, 0.13):
        a = 2 * math.pi * k / 5 + off
        r0, r1 = 0.07, RR - 0.035
        p0 = (hw - 0.035, r0 * math.cos(a), r0 * math.sin(a))
        p1 = (hw - 0.05, r1 * math.cos(a), r1 * math.sin(a))
        mid = mul(add(p0, p1), 0.5); d = sub(p1, p0)
        tang = (0, -math.sin(a), math.cos(a))
        WHEEL.oriented_box(mid, (0.012, 0, 0), mul(norm(d), length(d) / 2), mul(tang, 0.016), "aro")
# cubo, porcas e disco de freio
WHEEL.lathe_x([(hw - 0.07, 0.0), (hw - 0.07, 0.075), (hw - 0.028, 0.075), (hw - 0.02, 0.05), (hw - 0.02, 0.0)], 16, "aro")
for k in range(5):
    a = 2 * math.pi * k / 5 + math.pi / 5
    WHEEL.box(hw - 0.025, 0.045 * math.cos(a) - 0.009, 0.045 * math.sin(a) - 0.009,
              hw - 0.012, 0.045 * math.cos(a) + 0.009, 0.045 * math.sin(a) + 0.009, "cromo")
WHEEL.lathe_x([(-0.02, 0.0), (-0.02, 0.17), (0.0, 0.17), (0.0, 0.0)], 20, "disco", smooth=False)
WHEEL.lathe_x([(-hw + 0.02, RR - 0.012), (-hw + 0.02, 0.0)], 16, "baixo")   # fundo interno escuro

# ======================================================================
# Frames
# ======================================================================
def wy(y): return width(y)
FRAMES_DEF = [
    # nome, pai, posição (relativa ao pai), geometria (nome da peça) ou None
    (NAME,               None, (0, 0, 0), None),
    ("chassis_dummy",    NAME, (0, 0, 0), None),
    ("chassis",          "chassis_dummy", (0, 0, 0), "chassis"),
    ("chassis_vlo",      "chassis_dummy", (0, 0, 0), "vlo"),
    ("wheel_rf_dummy",   "chassis_dummy", (WH_X, AX_F, WH_Z), None),
    ("wheel",            "wheel_rf_dummy", (0, 0, 0), "wheel"),
    ("wheel_lf_dummy",   "chassis_dummy", (-WH_X, AX_F, WH_Z), None),
    ("wheel_rb_dummy",   "chassis_dummy", (WH_X, AX_R, WH_Z), None),
    ("wheel_lb_dummy",   "chassis_dummy", (-WH_X, AX_R, WH_Z), None),
    ("door_rf_dummy",    "chassis_dummy", (wy(0.8) * 0.97, FDOOR_Y[1], -0.05), None),
    ("door_lf_dummy",    "chassis_dummy", (-wy(0.8) * 0.97, FDOOR_Y[1], -0.05), None),
    ("door_rr_dummy",    "chassis_dummy", (WMAX * 0.98, RDOOR_Y[1], -0.05), None),
    ("door_lr_dummy",    "chassis_dummy", (-WMAX * 0.98, RDOOR_Y[1], -0.05), None),
    ("bonnet_dummy",     "chassis_dummy", (0, BONNET_Y[0], z_top(BONNET_Y[0])), None),
    ("boot_dummy",       "chassis_dummy", (0, BOOT_Y[1], z_top(BOOT_Y[1])), None),
    ("bump_front_dummy", "chassis_dummy", (0, 2.00, -0.20), None),
    ("bump_rear_dummy",  "chassis_dummy", (0, -2.00, -0.15), None),
    ("windscreen_dummy", "chassis_dummy", (0, 0.40, 0.50), None),
    ("exhaust_ok",       "chassis_dummy", EX_POS, "exhaust"),
    ("headlights",       "chassis_dummy", (0.62, 2.12, 0.07), None),
    ("taillights",       "chassis_dummy", (0.66, -2.17, 0.21), None),
    ("ped_frontseat",    "chassis_dummy", (0.38, -0.12, -0.10), None),
    ("ped_backseat",     "chassis_dummy", (0.38, -0.98, -0.10), None),
    ("exhaust",          "chassis_dummy", (EX_POS[0] + 0.06, -2.28, EX_POS[2]), None),
    ("engine",           "chassis_dummy", (0, 1.60, 0.0), None),
    ("petrolcap",        "chassis_dummy", (-0.89, -1.55, 0.12), None),
    ("ug_bonnet",        "chassis_dummy", (0, 1.35, z_top(1.35)), None),
    ("ug_boot",          "chassis_dummy", (0, -1.85, z_top(-1.85)), None),
    ("ug_spoiler",       "chassis_dummy", (0, -1.95, z_top(-1.95)), None),
    ("ug_roof",          "chassis_dummy", (0, -0.45, z_top(-0.45)), None),
    ("ug_nitro",         "chassis_dummy", (0, -1.80, 0.0), None),
    ("ug_wing_left",     "chassis_dummy", (-WMAX, 0.0, -0.38), None),
    ("ug_wing_right",    "chassis_dummy", (WMAX, 0.0, -0.38), None),
]
for comp in ("door_rf", "door_lf", "door_rr", "door_lr", "bonnet", "boot",
             "bump_front", "bump_rear", "windscreen"):
    FRAMES_DEF.append((f"{comp}_ok", f"{comp}_dummy", (0, 0, 0), comp))
    FRAMES_DEF.append((f"{comp}_dam", f"{comp}_dummy", (0, 0, 0), comp + "#dam"))

names = [f[0] for f in FRAMES_DEF]
def world_pos(name):
    for n, parent, pos, _ in FRAMES_DEF:
        if n == name:
            return pos if parent is None else add(world_pos(parent), pos)

# geometrias no espaço local de cada frame
GEOMS = {}
for n, parent, pos, g in FRAMES_DEF:
    if g is None: continue
    key = g.split("#")[0]
    if key == "wheel": GEOMS[g] = WHEEL
    elif key == "exhaust": GEOMS[g] = EX
    elif key == "vlo": GEOMS[g] = VLO
    else: GEOMS[g] = parts[key].translated(world_pos(n))

# ======================================================================
# Colisão COL3
# ======================================================================
SURF = 63
spheres = []
for y in (-1.85, -1.25, -0.62, 0.0, 0.62, 1.25, 1.85):
    for x in (-0.55, 0.55):
        spheres.append(((x, y, -0.16), 0.30))
for y in (-0.80, -0.15):
    for x in (-0.42, 0.42):
        spheres.append(((x, y, 0.48), 0.28))
for x in (-0.45, 0.45):
    spheres.append(((x, 1.55, -0.02), 0.26))
    spheres.append(((x, -1.75, 0.05), 0.26))
lowest = min(c[2] - r for c, r in spheres)
assert lowest > GROUND + 0.12, lowest

def col_mesh():
    ys = [-L + 0.01, -2.1, -1.8, -1.5, -1.1, -0.6, 0.0, 0.6, 1.0, 1.5, 1.9, 2.1, L - 0.01]
    secs = []
    for y in ys:
        s = section(y)
        idx = [0, 2, 4, 6, 6 + 3, 6 + 7, 6 + 12]
        secs.append([(s[j][0], y, s[j][1]) for j in idx])
    verts, faces = [], []
    def vid(p):
        verts.append(p); return len(verts) - 1
    grid = [[vid(p) for p in row] + [vid((-p[0], p[1], p[2])) for p in row] for row in secs]
    n = len(secs[0])
    for i in range(len(secs) - 1):
        for j in range(n - 1):
            a, b, c, d = grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]
            faces += [(a, b, c), (a, c, d)]
            a, b, c, d = grid[i][n + j], grid[i + 1][n + j], grid[i + 1][n + j + 1], grid[i][n + j + 1]
            faces += [(a, c, b), (a, d, c)]
    return verts, faces

def col3():
    verts, faces = col_mesh()
    boxes = [((-WMAX * 0.95, -L, -0.42), (WMAX * 0.95, L, 0.10))]
    mn = [min(min(c[i] - r for c, r in spheres), min(v[i] for v in verts)) for i in range(3)]
    mx = [max(max(c[i] + r for c, r in spheres), max(v[i] for v in verts)) for i in range(3)]
    mn[2] = min(mn[2], GROUND)
    ctr = [(a + b) / 2 for a, b in zip(mn, mx)]
    rad = math.dist(ctr, mx)
    H = 116
    body = b""
    off_sph = H + len(body)
    for c, r in spheres:
        body += struct.pack("<4f4B", *c, r, SURF, 0, 0, 0)
    off_box = H + len(body)
    for a, b in boxes:
        body += struct.pack("<6f4B", *a, *b, SURF, 0, 0, 0)
    off_vert = H + len(body)
    for v in verts:
        body += struct.pack("<3h", *(int(round(c * 128)) for c in v))
    body += b"\0" * (-len(body) % 4)
    off_face = H + len(body)
    for a, b, c in faces:
        body += struct.pack("<3H2B", a, b, c, SURF, 0)
    end = H + len(body)
    hdr = struct.pack("<HHHBxIIIIIII", len(spheres), len(boxes), len(faces), 0, 2,
                      off_sph, off_box, 0, off_vert, off_face, 0)
    hdr += struct.pack("<III", 0, end, end)
    data = NAME.encode()[:21].ljust(22, b"\0") + struct.pack("<H", 0)
    data += struct.pack("<10f", *mn, *mx, *ctr, rad) + hdr + body
    assert len(data) + 4 == end          # offsets contam a partir do campo "size"
    return b"COL3" + struct.pack("<I", len(data)) + data, len(verts), len(faces)

# ======================================================================
# RenderWare
# ======================================================================
def chunk(typ, data, ver=RW):
    return struct.pack("<III", typ, len(data), ver) + data

IDENT = (1, 0, 0, 0, 1, 0, 0, 0, 1)

def frame_list():
    s = struct.pack("<I", len(FRAMES_DEF))
    for n, parent, pos, _ in FRAMES_DEF:
        pi = -1 if parent is None else names.index(parent)
        s += struct.pack("<9f3fiI", *IDENT, *pos, pi, 0)
    out = chunk(0x01, s)
    for n, *_ in FRAMES_DEF:
        out += chunk(0x03, chunk(0x0253F2FE, n.encode()))
    return chunk(0x0E, out)

def material(name):
    s = struct.pack("<I4BIIfff", 0, *mat_rgba(name), 0, 0, 1.0, 0.0, 1.0)
    return chunk(0x07, chunk(0x01, s) + chunk(0x03, b""))

def geometry(mesh):
    flags = 0x02 | 0x10 | 0x20 | 0x40            # posições, normais, luz, cor do material
    nv, nt = len(mesh.v), len(mesh.t)
    s = struct.pack("<IIII", flags, nt, nv, 1)
    for a, b, c, m in mesh.t:
        s += struct.pack("<4H", b, a, m, c)
    xs = [p[0] for p in mesh.v]; ys = [p[1] for p in mesh.v]; zs = [p[2] for p in mesh.v]
    ctr = ((max(xs)+min(xs))/2, (max(ys)+min(ys))/2, (max(zs)+min(zs))/2)
    rad = max(math.dist(ctr, p) for p in mesh.v)
    s += struct.pack("<4fII", *ctr, rad, 1, 1)
    for p in mesh.v: s += struct.pack("<3f", *p)
    for n in mesh.n: s += struct.pack("<3f", *n)
    mats = struct.pack("<I", len(mesh.mats)) + struct.pack("<i", -1) * len(mesh.mats)
    matlist = chunk(0x08, chunk(0x01, mats) + b"".join(material(m) for m in mesh.mats))
    splits = []
    for mi in range(len(mesh.mats)):
        idx = [i for a, b, c, m in mesh.t if m == mi for i in (a, b, c)]
        if idx: splits.append((mi, idx))
    bm = struct.pack("<III", 0, len(splits), sum(len(i) for _, i in splits))
    for mi, idx in splits:
        bm += struct.pack("<II", len(idx), mi) + struct.pack(f"<{len(idx)}I", *idx)
    return chunk(0x0F, chunk(0x01, s) + matlist + chunk(0x03, chunk(0x050E, bm)))

def clump():
    atom_frames = [(i, f[3]) for i, f in enumerate(FRAMES_DEF) if f[3] is not None]
    geo_keys = [g for _, g in atom_frames]
    out = chunk(0x01, struct.pack("<III", len(atom_frames), 0, 0))
    out += frame_list()
    out += chunk(0x1A, chunk(0x01, struct.pack("<I", len(geo_keys))) +
                 b"".join(geometry(GEOMS[g]) for g in geo_keys))
    for gi, (fi, g) in enumerate(atom_frames):
        out += chunk(0x14, chunk(0x01, struct.pack("<4I", fi, gi, 5, 0)) + chunk(0x03, b""))
    col, ncv, ncf = col3()
    out += chunk(0x03, chunk(0x0253F2FA, col))
    return chunk(0x10, out), ncv, ncf

# ======================================================================
# OBJ (Blender) - carro montado, só peças _ok
# ======================================================================
PREVIEW = {"pintura1": (150, 20, 24), "pintura2": (25, 25, 28)}
def write_obj(path):
    with open(path, "w") as f:
        f.write(f"# {NAME} - sedã esportivo (Z para cima)\nmtllib {NAME}.mtl\n")
        base = 1
        for n, parent, pos, g in FRAMES_DEF:
            if g is None or g.endswith("#dam") or g == "vlo": continue
            insts = [(world_pos(n), 1)]
            if g == "wheel":
                insts = [(world_pos(w), -1 if world_pos(w)[0] < 0 else 1)
                         for w in ("wheel_rf_dummy", "wheel_lf_dummy", "wheel_rb_dummy", "wheel_lb_dummy")]
            for off, sx in insts:
                m = GEOMS[g]
                f.write(f"o {n}_{len(insts) > 1 and int(off[1] > 0)}{'L' if sx < 0 else ''}\n")
                for p in m.v: f.write("v %.5f %.5f %.5f\n" % (p[0] * sx + off[0], p[1] + off[1], p[2] + off[2]))
                for q in m.n: f.write("vn %.5f %.5f %.5f\n" % (q[0] * sx, q[1], q[2]))
                cur = None
                for a, b, c, mi in m.t:
                    if mi != cur:
                        cur = mi; f.write(f"usemtl {m.mats[mi]}\n")
                    tri = (a, b, c) if sx > 0 else (a, c, b)
                    f.write("f " + " ".join(f"{base+i}//{base+i}" for i in tri) + "\n")
                base += len(m.v)
    with open(path[:-4] + ".mtl", "w") as f:
        for k, (r, g, b, a) in MATS.items():
            r, g, b = PREVIEW.get(k, (r, g, b))
            f.write(f"newmtl {k}\nKd {r/255:.3f} {g/255:.3f} {b/255:.3f}\nd {a/255:.3f}\n\n")

if __name__ == "__main__":
    data, ncv, ncf = clump()
    open(f"{NAME}.dff", "wb").write(data)
    write_obj(f"{NAME}.obj")
    tris = {g: len(m.t) for g, m in GEOMS.items() if not g.endswith("#dam")}
    print(f"{NAME}.dff: {len(data)} bytes, {sum(tris.values())} triângulos (sem contar _dam)")
    print("  " + ", ".join(f"{k} {v}" for k, v in tris.items()))
    print(f"  colisão: {len(spheres)} esferas, malha {ncf} tris | chão z={GROUND:.2f}, "
          f"esfera mais baixa z={lowest:.2f}")

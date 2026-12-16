#!/usr/bin/env python3
"""
Gera sultan.dff: sedã de luxo de 4 portas (design próprio, não copia nenhum
carro real) para substituir o Sultan (ID 560) do GTA San Andreas.

- RenderWare 3.6.0.3 (0x1803FFFF), formato PC do GTA SA
- Sem texturas (só cores de material); o sultan.txd original pode ficar como está
- Pintura: cor primária (60,255,0) na carroceria, secundária (255,0,175) no teto
  e nas colunas (bicolor; use a mesma cor nas duas para ficar de uma cor só)
- Peças separadas com estado _ok e _dam: 4 portas, capô, porta-malas,
  para-choques e para-brisa
- Pontos de tuning (ug_*), chassis_vlo (versão de longe)
- Colisão COL3 embutida: esferas (seguram o carro no chão do mundo), caixa e
  malha simplificada da carroceria

A carroceria é um "loft": seções transversais calculadas ao longo do
comprimento (Y), recortadas em peças pelas linhas de porta, capô etc.
Vincos (linha de cintura, ombro) ficam marcados porque as normais não são
suavizadas entre grupos de faixas.

Uso:  python3 gerar_sultan.py [nome_do_modelo]    (padrão: sultan)
"""
import math, struct, sys

NAME = sys.argv[1] if len(sys.argv) > 1 else "sultan"
RW = 0x1803FFFF

# ======================================================================
# Cores (como devem aparecer no jogo; ver GANHO_LUZ)
# ======================================================================
MATS = {
    "pintura1":   (60, 255, 0, 255),     # cor primária: carroceria
    "pintura2":   (255, 0, 175, 255),    # cor secundária: teto e colunas
    "vidro":      (32, 38, 46, 140),     # vidro fumê (transparente)
    "teto_vidro": (14, 16, 20, 255),     # teto solar panorâmico (preto brilhante)
    "farol":      (225, 228, 232, 255),
    "led":        (255, 255, 250, 255),
    "lanterna":   (110, 8, 14, 255),     # lanterna fumê
    "preto":      (16, 16, 18, 255),     # preto brilhante: colunas, grade
    "baixo":      (30, 30, 32, 255),     # assoalho, caixa de roda
    "cromo":      (238, 238, 242, 255),
    "couro":      (44, 44, 48, 255),     # acabamento interno escuro
    "madeira":    (112, 66, 36, 255),
    "carpete":    (34, 31, 29, 255),
    "tela":       (12, 16, 24, 255),
    "teto":       (196, 188, 172, 255),  # forro do teto
    "placa":      (228, 228, 228, 255),
    "pneu":       (26, 26, 26, 255),
    "aro":        (34, 35, 38, 255),     # roda preta
    "aro_escuro": (60, 62, 66, 255),
    "disco":      (110, 110, 112, 255),
    "vidro_vlo":  (24, 28, 34, 255),     # vidro opaco da versão de longe
    "grade":      (40, 42, 46, 255),     # colmeia da grade / aletas
    "prata":      (200, 202, 206, 255),  # molduras prateadas da frente
    "led_vermelho": (255, 40, 40, 255),
    "banco":      (36, 36, 40, 255),     # bancos esportivos escuros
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
        fn = cross(sub(pb, pa), sub(pc, pa))
        if length(fn) < 1e-9:
            return
        # normal de vértice muito diferente da face gera mancha escura ("amassado"):
        # nesses casos usa a normal da própria face
        fn = norm(fn)
        na, nb, nc = [n if dot(n, fn) > 0.5 else fn for n in (na, nb, nc)]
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
L = 2.32                     # meio comprimento (4,64 m)
WMAX = 0.905                 # meia largura da carroceria (1,81 m; 1,86 m nos para-lamas)
FLARE = 0.025                # alargamento dos para-lamas sobre as rodas
AX_F, AX_R = 1.38, -1.34     # eixos (entre-eixos 2,72 m)
WH_R, WH_W = 0.345, 0.255    # roda aro 19 (0,69 m de diâmetro)
WH_X = 0.79
WH_Z = -0.28
GROUND = WH_Z - WH_R         # chão em z = -0.625
ARCH_R = 0.385               # caixa de roda justa

# cortes (Y) das peças
BONNET_Y = (0.80, 2.17)
COWL_Y = (0.68, 0.80)
WSCREEN_Y = (-0.02, 0.68)
ROOF_Y = (-0.80, -0.02)
RWIN_Y = (-1.52, -0.80)
BOOT_Y = (-2.24, -1.56)
FDOOR_Y = (-0.40, 0.84)
RDOOR_Y = (-1.22, -0.47)
QWIN_Y = (-1.42, -1.22)      # vigia atrás da porta traseira
BUMP_F_Y, BUMP_F_Z = 1.85, 0.07
BUMP_R_Y, BUMP_R_Z = -1.95, 0.12

_PCHIP = {}

def _pchip_slopes(pts):
    """inclinações de Fritsch-Carlson: curva C1, sem ondas e sem passar do ponto"""
    ys = [p[0] for p in pts]; zs = [p[1] for p in pts]
    h = [ys[i + 1] - ys[i] for i in range(len(ys) - 1)]
    d = [(zs[i + 1] - zs[i]) / h[i] for i in range(len(h))]
    m = [d[0]] + [0.0] * (len(ys) - 2) + [d[-1]]
    for i in range(1, len(ys) - 1):
        if d[i - 1] * d[i] <= 0:
            m[i] = 0.0
        else:
            w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    return ys, zs, h, m

def curve(y, pts):
    """interpola z(y) pelos pontos de controle com uma curva contínua e lisa"""
    key = id(pts)
    if key not in _PCHIP:
        _PCHIP[key] = _pchip_slopes(sorted(pts))
    ys, zs, h, m = _PCHIP[key]
    if y <= ys[0]: return zs[0]
    if y >= ys[-1]: return zs[-1]
    for i in range(len(h)):
        if ys[i] <= y <= ys[i + 1]:
            t = (y - ys[i]) / h[i]
            h00, h10 = 2*t**3 - 3*t**2 + 1, t**3 - 2*t**2 + t
            h01, h11 = -2*t**3 + 3*t**2, t**3 - t**2
            return h00 * zs[i] + h10 * h[i] * m[i] + h01 * zs[i + 1] + h11 * h[i] * m[i + 1]

# perfil de sedã esportivo: bico baixo, capô subindo, para-brisa inclinado,
# teto curto, vidro traseiro rápido e tampa curta com borda
Z_TOP = [(2.32, 0.10), (2.27, 0.17), (2.17, 0.21), (1.40, 0.27), (0.80, 0.315), (0.68, 0.325),
         (-0.02, 0.795), (-0.35, 0.815), (-0.80, 0.79), (-1.20, 0.62), (-1.52, 0.44),
         (-1.62, 0.415), (-2.12, 0.40), (-2.24, 0.41), (-2.29, 0.37), (-2.32, 0.22)]
Z_BELT = [(2.32, 0.10), (0.68, 0.255), (-1.8, 0.355), (-2.32, 0.32)]   # cintura subindo para trás
Z_BOT = [(2.32, -0.30), (2.22, -0.41), (1.90, -0.44), (-1.90, -0.44), (-2.20, -0.38), (-2.32, -0.24)]

def z_top(y): return curve(y, Z_TOP)
def z_belt(y): return min(curve(y, Z_BELT), z_top(y) - 0.05)
def z_bot(y): return curve(y, Z_BOT)

def width(y):
    t = min(abs(y) / L, 1.0)
    base = WMAX * (1 - t ** 7) ** (1 / 7)
    flare = sum(FLARE * math.exp(-((y - ax) / 0.50) ** 2) for ax in (AX_F, AX_R))
    return base + flare * (1 - t ** 7) ** (1 / 7)

N_LOW = 8           # segmentos inferiores (0..7)
N_UP = 16           # segmentos da curva superior (8..23)
def smooth_group(p):
    """vinco no canto de baixo, na linha de cintura e no ombro"""
    if p < 2: return 0
    if p < 6: return 1
    if p < 8: return 2
    return 3

def section(y):
    """pontos (x, z) do lado direito, de baixo-centro até topo-centro"""
    W = max(width(y), 1e-4)
    zb, zbelt, zt = z_bot(y), z_belt(y), z_top(y)
    hs = zbelt - zb
    lower = [(0.0, zb), (0.62 * W, zb), (0.90 * W, zb + 0.012), (0.950 * W, zb + 0.05),
             (0.962 * W, zb + 0.13), (0.992 * W, zb + 0.42 * hs), (1.0 * W, zb + 0.66 * hs),
             (0.982 * W, zbelt - 0.03), (0.950 * W, zbelt)]
    xs, h = 0.950 * W, zt - zbelt
    g = clamp((h - 0.12) / 0.25)                     # 0 = capô/tampa, 1 = cabine
    n_se = 3.4 - 0.5 * g
    tumble = 0.17 * g                               # cabine afinando para cima (esportivo)
    upper = []
    for k in range(1, N_UP + 1):
        th = (math.pi / 2) * k / N_UP
        c, s = math.cos(th) ** (2 / n_se), math.sin(th) ** (2 / n_se)
        if k == N_UP: c = 0.0
        upper.append((xs * c * (1 - tumble * s), zbelt + h * s))
    pts = lower + upper
    for axle in (AX_F, AX_R):                        # caixa de roda
        dy = y - axle
        if abs(dy) < ARCH_R:
            za = WH_Z + math.sqrt(ARCH_R ** 2 - dy ** 2)
            for i in range(2, 8):
                x, z = pts[i]
                if z < za:
                    pts[i] = (x, za)
    return pts

def stations():
    ys = set()
    n = 84
    for i in range(n + 1):
        u = -1 + 2 * i / n
        ys.add(round(L * math.sin(u * math.pi / 2), 4))
    for e in (0.985, 0.993, 0.998, 0.9995):
        ys.add(round(L * e, 4)); ys.add(round(-L * e, 4))
    for r in (BONNET_Y, COWL_Y, WSCREEN_Y, ROOF_Y, RWIN_Y, BOOT_Y, FDOOR_Y, RDOOR_Y, QWIN_Y):
        ys.update(r)
    ys.update((BUMP_F_Y, BUMP_R_Y))
    for axle in (AX_F, AX_R):
        for k in range(-10, 11):
            ys.add(round(axle + ARCH_R * k / 10, 4))
    ys = sorted(ys)
    out = [ys[0]]
    for y in ys[1:]:
        if y - out[-1] > 0.005: out.append(y)
    return out

YS = stations()
GRID = [[(x, y, z) for (x, z) in section(y)] for y in YS]      # lado direito
NI, NP = len(YS), len(GRID[0])

def grid_normals():
    """normais por vértice, suavizadas só dentro do mesmo grupo (vincos nítidos)"""
    acc = {}
    for i in range(NI - 1):
        for p in range(NP - 1):
            g = smooth_group(p)
            a, b, c, d = GRID[i][p], GRID[i + 1][p], GRID[i + 1][p + 1], GRID[i][p + 1]
            n = add(cross(sub(b, a), sub(c, a)), cross(sub(c, a), sub(d, a)))
            for key in ((g, i, p), (g, i + 1, p), (g, i + 1, p + 1), (g, i, p + 1)):
                acc[key] = add(acc.get(key, (0.0, 0.0, 0.0)), n)
    out = {}
    for (g, i, p), n in acc.items():
        if p in (0, NP - 1): n = (0.0, n[1], n[2])
        out[(g, i, p)] = norm(n) if length(n) > 1e-12 else (0.0, 0.0, 1.0)
    return out

GN = grid_normals()

# ======================================================================
# Classificação de cada face da carroceria: (peça, material)
# ======================================================================
def in_rng(y, r): return r[0] < y < r[1]

def grille_half_width(z):
    """grade trapezoidal: mais larga embaixo"""
    return 0.40 + 0.32 * clamp((0.10 - z) / 0.40)

def classify(i, p):
    yc = (YS[i] + YS[i + 1]) / 2
    a, c = GRID[i][p], GRID[i + 1][p + 1]
    xc, zc = abs((a[0] + c[0]) / 2), (a[2] + c[2]) / 2
    belt = z_belt(yc)
    lower = p < N_LOW
    k = p - N_LOW
    arch = any(abs(yc - ax) < ARCH_R and zc < WH_Z + ARCH_R + 0.01 for ax in (AX_F, AX_R))

    # ---- para-choques ----
    if yc > BUMP_F_Y and zc < BUMP_F_Z:
        if p <= 2: return "bump_front", "preto"                        # splitter
        return "bump_front", "pintura1"
    if yc < BUMP_R_Y and zc < BUMP_R_Z:
        if p <= 1: return "bump_rear", "baixo"
        if yc < -2.20 and zc < -0.25: return "bump_rear", "preto"     # difusor
        return "bump_rear", "pintura1"
    if yc > 2.17:
        return "chassis", "pintura1"
    if yc < -2.24:
        return "chassis", "pintura1"

    if lower:
        if p <= 1: return "chassis", "baixo"
        if p in (2, 3): return "chassis", ("baixo" if arch else "preto")    # saia lateral preta
        if arch and p <= 4 and zc < WH_Z + 0.05: return "chassis", "baixo"
        for door, r in (("door_rf", FDOOR_Y), ("door_rr", RDOOR_Y)):
            if in_rng(yc, r): return door, "pintura1"
        return "chassis", "pintura1"

    # ---- parte de cima: molduras e colunas pretas, teto na cor do carro ----
    for door, r in (("door_rf", FDOOR_Y), ("door_rr", RDOOR_Y)):
        if in_rng(yc, r) and k <= 9:
            if k == 0: return door, "pintura1"
            if k in (1, 9): return door, "preto"
            edge = min(yc - r[0], r[1] - yc) < 0.035
            return door, ("preto" if edge or zc < belt + 0.02 else "vidro")
    if in_rng(yc, BONNET_Y) and k >= 1: return "bonnet", "pintura1"
    if in_rng(yc, COWL_Y) and k >= 1: return "chassis", ("preto" if k >= 10 else "pintura1")
    if in_rng(yc, BOOT_Y) and k >= 1: return "boot", "pintura1"
    if k <= 9 and in_rng(yc, (FDOOR_Y[0] - 0.07, FDOOR_Y[0])):           # coluna B
        return "chassis", ("pintura1" if k == 0 else "preto")
    if k <= 9 and in_rng(yc, QWIN_Y):                                       # vigia
        if k == 0: return "chassis", "pintura1"
        if k in (1, 9): return "chassis", "preto"
        return "chassis", ("vidro" if yc > QWIN_Y[0] + 0.03 and zc > belt + 0.02 else "preto")
    if k <= 9 and in_rng(yc, (BOOT_Y[1], QWIN_Y[0])):                      # coluna C
        return "chassis", "pintura1"
    if in_rng(yc, WSCREEN_Y):
        if k >= 11: return "windscreen", "vidro"
        return "chassis", "preto"                                            # coluna A
    if in_rng(yc, RWIN_Y):
        if k >= 11: return "chassis", "vidro"
        return "chassis", "pintura1"
    return "chassis", "pintura1"

# ======================================================================
# Monta as peças da carroceria (com espelhamento esquerdo/direito)
# ======================================================================
parts = {}
def part(name):
    if name not in parts:
        parts[name] = Mesh()
    return parts[name]

def mirror_name(name):
    return name.replace("_rf", "_lf").replace("_rr", "_lr")

for i in range(NI - 1):
    for p in range(NP - 1):
        pname, mname = classify(i, p)
        g = smooth_group(p)
        quad = [(i, p), (i + 1, p), (i + 1, p + 1), (i, p + 1)]
        P0 = [GRID[a][b] for a, b in quad]
        N0 = [GN[(g, a, b)] for a, b in quad]
        for side in (1, -1):
            name = pname if side > 0 else mirror_name(pname)
            m = part(name)
            P, Nn = P0, N0
            if side < 0:
                P = [(-x, y, z) for x, y, z in P][::-1]
                Nn = [(-x, y, z) for x, y, z in Nn][::-1]
            m.add_tri(P[0], P[1], P[2], Nn[0], Nn[1], Nn[2], mname)
            m.add_tri(P[0], P[2], P[3], Nn[0], Nn[2], Nn[3], mname)

# ======================================================================
# Peças "decalcadas" na lataria: um raio parte de fora do carro, acha o
# ponto da superfície e a peça é montada ali, alguns mm para fora.
# Bordas retas mesmo nos cantos curvos.
# ======================================================================
def _tris_where(keep):
    tris = []
    for i in range(NI - 1):
        yc = (YS[i] + YS[i + 1]) / 2
        if not keep(yc): continue
        for p in range(NP - 1):
            a, b, c, d = GRID[i][p], GRID[i + 1][p], GRID[i + 1][p + 1], GRID[i][p + 1]
            tris += [(a, b, c), (a, c, d)]
    return tris

_TRIS = {"frente": _tris_where(lambda y: y > 1.75), "tras": _tris_where(lambda y: y < -1.75),
         "cima": _tris_where(lambda y: 1.2 < y < 2.1), "lado": _tris_where(lambda y: 0.6 < y < 1.2)}
_RAY = {"frente": ((0, 3.0, 0), (0, -1.0, 0)), "tras": ((0, -3.0, 0), (0, 1.0, 0)),
        "cima": ((0, 0, 3.0), (0, 0, -1.0)), "lado": ((3.0, 0, 0), (-1.0, 0, 0))}

def surface_hit(u, v, view):
    """ponto e normal da lataria. frente/tras: (u, v) = (x, z); cima: (x, y); lado: (y, z)"""
    o0, dvec = _RAY[view]
    sgn = -1 if (view != "lado" and u < 0) else 1
    au = abs(u) if view != "lado" else u
    if view in ("frente", "tras"): o = (au, o0[1], v)
    elif view == "cima": o = (au, v, o0[2])
    else: o = (o0[0], au, v)
    best = None
    for a, b, c in _TRIS[view]:
        e1, e2 = sub(b, a), sub(c, a)
        pv = cross(dvec, e2); det = dot(e1, pv)
        if abs(det) < 1e-12: continue
        tv = sub(o, a); uu = dot(tv, pv) / det
        if uu < -1e-6 or uu > 1 + 1e-6: continue
        qv = cross(tv, e1); vv = dot(dvec, qv) / det
        if vv < -1e-6 or uu + vv > 1 + 1e-6: continue
        t = dot(e2, qv) / det
        if t > 0 and (best is None or t < best[0]):
            best = (t, norm(cross(e1, e2)))
    if best is None:
        return None
    t, n = best
    p = add(o, mul(dvec, t))
    if dot(n, dvec) > 0: n = mul(n, -1)
    if sgn < 0: p, n = (-p[0], p[1], p[2]), (-n[0], n[1], n[2])
    return p, n

def decal_uv(mesh, f, view, mat, nu=10, nv=2, lift=0.004, mirror=False):
    """faixa definida por f(s, t) -> (u, v), s e t de 0 a 1, colada na lataria.
    mat pode ser um nome ou uma função (ks, kt) -> nome. mirror=True faz também o lado esquerdo"""
    for side in ((1, -1) if mirror else (1,)):
        rows = []
        for j in range(nv + 1):
            row = []
            for k in range(nu + 1):
                u, v = f(k / nu, j / nv)
                if view != "lado": u *= side
                h = surface_hit(u, v, view)
                if h is not None and view == "lado" and side < 0:
                    p, n = h; h = ((-p[0], p[1], p[2]), (-n[0], n[1], n[2]))
                row.append(None if h is None else (add(h[0], mul(h[1], lift)), h[1]))
            rows.append(row)
        for j in range(nv):
            for k in range(nu):
                q = [rows[j][k], rows[j][k + 1], rows[j + 1][k + 1], rows[j + 1][k]]
                if any(x is None for x in q): continue
                P = [x[0] for x in q]; Nn = [x[1] for x in q]
                fn = cross(sub(P[1], P[0]), sub(P[2], P[0]))
                if dot(fn, add(Nn[0], Nn[2])) < 0:
                    P, Nn = P[::-1], Nn[::-1]
                mm = mat(k, j) if callable(mat) else mat
                mesh.add_tri(P[0], P[1], P[2], Nn[0], Nn[1], Nn[2], mm)
                mesh.add_tri(P[0], P[2], P[3], Nn[0], Nn[2], Nn[3], mm)

def rect(u0, u1, v0, v1):
    return lambda s, t: (u0 + (u1 - u0) * s, v0 + (v1 - v0) * t)

# --- grade trapezoidal grande em colmeia (na carroceria e no para-choque) ---
GZ0, GZ1 = -0.31, 0.12
def grille_f(s, t):
    z = GZ0 + (GZ1 - GZ0) * t
    return ((-1 + 2 * s) * grille_half_width(z), z)
colmeia = lambda k, j: "grade" if (k + j) % 2 else "preto"
decal_uv(part("bump_front"), lambda s, t: grille_f(s, t * (0.07 - GZ0) / (GZ1 - GZ0)),
         "frente", colmeia, nu=30, nv=10, lift=0.006)
decal_uv(part("chassis"), lambda s, t: grille_f(s, (0.07 - GZ0 + t * (GZ1 - 0.07)) / (GZ1 - GZ0)),
         "frente", colmeia, nu=30, nv=2, lift=0.006)
# molduras prateadas em "bumerangue" dos lados da grade
def boomerang(s, t, w=0.022):
    z = GZ1 - (GZ1 - GZ0 - 0.02) * s
    return (grille_half_width(z) + 0.01 + w * t, z)
decal_uv(part("bump_front"), lambda s, t: boomerang(0.33 + 0.67 * s, t), "frente", "prata",
         nu=12, nv=1, lift=0.008, mirror=True)
decal_uv(part("chassis"), lambda s, t: boomerang(0.33 * s, t), "frente", "prata",
         nu=6, nv=1, lift=0.008, mirror=True)
# barra preta brilhante no topo da grade
decal_uv(part("chassis"), lambda s, t: ((-1 + 2 * s) * 0.42, GZ1 + 0.005 + 0.025 * t), "frente",
         "preto", nu=20, nv=1, lift=0.006)
# faróis finos inclinados com LED por cima
def farol(s, t, z0=0.10, z1=0.150, rise=0.045):
    x = 0.47 + 0.40 * s
    z = z0 + rise * s + (z1 - z0) * t
    return (x, z)
decal_uv(part("chassis"), farol, "frente", "farol", nu=12, nv=2, mirror=True)
decal_uv(part("chassis"), lambda s, t: farol(s, t, 0.150, 0.163), "frente", "led", nu=12, nv=1,
         lift=0.005, mirror=True)
# entradas de ar laterais do para-choque e LED de milha
decal_uv(part("bump_front"), rect(0.78, 0.90, -0.30, -0.08), "frente", "preto", nu=4, nv=4, mirror=True)
decal_uv(part("bump_front"), rect(0.79, 0.89, -0.10, -0.085), "frente", "led", nu=4, nv=1,
         lift=0.006, mirror=True)
# lanternas traseiras finas que contornam o canto + friso preto entre elas
decal_uv(part("chassis"), rect(0.42, 0.89, 0.10, 0.185), "tras", "lanterna", nu=12, nv=2, mirror=True)
decal_uv(part("chassis"), rect(0.42, 0.89, 0.185, 0.20), "tras", "led_vermelho", nu=12, nv=1,
         lift=0.005, mirror=True)
decal_uv(part("chassis"), rect(-0.42, 0.42, 0.125, 0.165), "tras", "preto", nu=14, nv=1)
decal_uv(part("bump_rear"), rect(0.70, 0.86, -0.11, -0.085), "tras", "lanterna", nu=4, nv=1, mirror=True)
# saídas de ar do capô (aletas)
for x0, x1 in ((0.10, 0.36),):
    decal_uv(part("bonnet"), rect(x0, x1, 1.62, 1.90), "cima",
             lambda k, j: "preto" if j % 2 == 0 else "grade", nu=6, nv=8, lift=0.004, mirror=True)
# saída de ar do para-lama, atrás da roda dianteira (corte inclinado)
decal_uv(part("chassis"), lambda s, t: (0.88 + 0.05 * s - 0.04 * t, 0.00 + 0.16 * t), "lado", "preto",
         nu=4, nv=6, lift=0.004, mirror=True)

# ======================================================================
# Detalhes
# ======================================================================
C = part("chassis")
# --- interior esportivo escuro ---
C.box(-0.55, -1.55, -0.33, 0.55, 0.78, -0.30, "carpete")
C.box(-0.82, 0.38, -0.06, 0.82, 0.68, 0.15, "couro")                      # painel
C.box(-0.82, 0.34, 0.15, 0.82, 0.60, 0.19, "preto")
C.box(-0.20, 0.36, 0.10, 0.20, 0.39, 0.22, "tela")
C.box(-0.11, -0.55, -0.30, 0.11, 0.40, -0.08, "couro")                    # console
C.box(-0.03, 0.02, -0.08, 0.03, 0.08, 0.04, "preto")                      # câmbio
for sx in (-1, 1):                                                        # bancos tipo concha
    x = sx * 0.38
    C.box(x - 0.24, -0.45, -0.30, x + 0.24, 0.10, -0.13, "banco")
    C.box(x - 0.24, -0.45, -0.16, x - 0.19, 0.08, -0.07, "banco")         # abas laterais
    C.box(x + 0.19, -0.45, -0.16, x + 0.24, 0.08, -0.07, "banco")
    C.oriented_box((x, -0.52, 0.20), (0.23, 0, 0), (0, 0.07, -0.02), (0, 0.07, 0.34), "banco")
    C.oriented_box((x, -0.58, 0.62), (0.11, 0, 0), (0, 0.06, 0), (0, 0.02, 0.07), "banco")
C.box(-0.56, -1.30, -0.30, 0.56, -0.85, -0.12, "banco")                   # banco traseiro
C.oriented_box((0, -1.36, 0.14), (0.58, 0, 0), (0, 0.07, -0.03), (0, 0.08, 0.27), "banco")
SW = (-0.38, 0.24, 0.15)                                                  # volante
for k in range(16):
    a0, a1 = 2 * math.pi * k / 16, 2 * math.pi * (k + 1) / 16
    r = 0.175
    p0 = (SW[0] + r * math.cos(a0), SW[1] + 0.07 * math.sin(a0), SW[2] + r * math.sin(a0) * 0.93)
    p1 = (SW[0] + r * math.cos(a1), SW[1] + 0.07 * math.sin(a1), SW[2] + r * math.sin(a1) * 0.93)
    mid = mul(add(p0, p1), 0.5); d = sub(p1, p0)
    C.oriented_box(mid, mul(norm(d), length(d) / 2 + 0.006), (0, 0.02, 0), (0, 0, 0.02), "preto")
C.oriented_box(SW, (0.15, 0, 0), (0, 0.015, 0), (0, 0, 0.022), "preto")
C.oriented_box(add(SW, (0, 0.12, -0.05)), (0.035, 0, 0), (0, 0.12, 0), (0, 0, 0.035), "preto")

# --- splitter dianteiro preto saliente ---
BF = part("bump_front")
yf = 2.31
BF.oriented_box((0, 2.17, z_bot(2.20) - 0.010), (0.84, 0, 0), (0, 0.09, 0), (0, 0, 0.010), "preto")
BF.box(-0.20, 2.315, -0.20, 0.20, 2.330, -0.10, "placa")                 # suporte de placa
# --- difusor e placa traseira ---
BR = part("bump_rear")
BR.box(-0.26, -2.335, -0.08, 0.26, -2.320, 0.05, "placa")
BR.box(-0.27, -2.326, -0.09, 0.27, -2.314, 0.06, "preto")
for xf in (-0.30, -0.15, 0.15, 0.30):                                     # aletas do difusor
    BR.box(xf - 0.008, -2.30, -0.37, xf + 0.008, -2.14, -0.27, "preto")

# --- aerofólio alto na tampa traseira (cor secundária) ---
BT = part("boot")
zw = z_top(-2.02)
for sx in (-1, 1):
    BT.oriented_box((sx * 0.56, -2.04, zw + 0.10), (0.012, 0, 0), (0, 0.055, 0.0), (0, -0.03, 0.10), "preto")
BT.oriented_box((0, -2.10, zw + 0.215), (0.80, 0, 0), (0, 0.15, 0.025), (0, -0.004, 0.016), "pintura2")
BT.oriented_box((0, -2.235, zw + 0.205), (0.80, 0, 0), (0, 0.02, 0), (0, 0, 0.028), "pintura2")    # gurney
for sx in (-1, 1):
    BT.box(sx * 0.80, -2.28, zw + 0.13, sx * 0.815, -1.96, zw + 0.28, "pintura2")                 # laterais

# --- portas: retrovisores pretos e maçanetas ---
for door, sx in (("door_rf", 1), ("door_lf", -1)):
    D = part(door)
    yb = 0.62
    zb2 = z_belt(yb)
    xw = sx * width(yb) * 0.93
    D.oriented_box((xw + sx * 0.05, yb - 0.01, zb2 + 0.03), (0.05, 0, 0), (0, 0.03, 0), (0, 0, 0.012), "preto")
    D.oriented_box((xw + sx * 0.13, yb - 0.03, zb2 + 0.075), (0.075, 0, 0.0), (0, 0.05, -0.005),
                   (0, 0.0, 0.05), "preto")
    D.box(xw + sx * 0.06, yb - 0.078, zb2 + 0.035, xw + sx * 0.20, yb - 0.074, zb2 + 0.115, "vidro")
for door, sx, yh in (("door_rf", 1, -0.28), ("door_lf", -1, -0.28),
                     ("door_rr", 1, -1.08), ("door_lr", -1, -1.08)):
    D = part(door)
    zh = z_belt(yh) - 0.06
    xw = sx * (width(yh) * 0.985)
    D.box(xw, yh - 0.07, zh - 0.012, xw + sx * 0.010, yh + 0.07, zh + 0.012, "pintura1")
    D.box(xw + sx * 0.010, yh - 0.06, zh - 0.004, xw + sx * 0.014, yh + 0.06, zh + 0.004, "preto")

# --- escapamento: duas ponteiras redondas (peça exhaust_ok) ---
EX_POS = (0.0, -2.30, -0.35)
EX = Mesh()
for sx in (-1, 1):
    m = Mesh()
    m.lathe_x([(-0.07, 0.0), (-0.07, 0.048), (0.07, 0.048), (0.07, 0.038), (0.04, 0.038), (0.04, 0.0)],
              14, "cromo")
    base = len(EX.v)
    EX.v += [(v[1] + sx * 0.48, v[0], v[2]) for v in m.v]   # troca X <-> Y: tubo ao longo de Y
    EX.n += [(n[1], n[0], n[2]) for n in m.n]
    EX.mats = ["cromo"]
    EX.t += [(base + a_, base + c_, base + b_, 0) for a_, b_, c_, _ in m.t]

# --- versão de longe (chassis_vlo) ---
VLO = Mesh()
def build_vlo():
    ys = sorted(set([YS[0]] + YS[::5] + [YS[-1]]))
    idx = [0, 2, 3, 4, 6, 8, 8 + 3, 8 + 6, 8 + 9, 8 + 12, 8 + 16]
    secs = {y: section(y) for y in ys}
    rows = [[(secs[y][j][0], y, secs[y][j][1]) for j in idx] for y in ys]
    for i in range(len(rows) - 1):
        yc = (ys[i] + ys[i + 1]) / 2
        for j in range(len(idx) - 1):
            k = idx[j] - N_LOW
            glass = (0 < k < 9 and QWIN_Y[0] + 0.05 < yc < FDOOR_Y[1]) or \
                    (k >= 9 and (in_rng(yc, WSCREEN_Y) or in_rng(yc, RWIN_Y)))
            mname = "vidro_vlo" if glass else ("baixo" if idx[j] < 4 else "pintura1")
            for sx in (1, -1):
                a, b, c, d = rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]
                if sx < 0:
                    a, b, c, d = [(-q[0], q[1], q[2]) for q in (d, c, b, a)]
                VLO.add_quad_flat(a, b, c, d, mname)
build_vlo()

# ======================================================================
# Roda aro 19 preta de raios finos em "Y" (frame "wheel"; o jogo espelha)
# ======================================================================
WHEEL = Mesh()
hw = WH_W / 2
R, RR = WH_R, 0.243          # raio do pneu, raio do aro
tire = [(-hw + 0.02, RR - 0.004), (-hw, RR + 0.02), (-hw - 0.004, R - 0.035), (-hw + 0.012, R - 0.008),
        (-hw + 0.04, R), (hw - 0.04, R), (hw - 0.012, R - 0.008), (hw + 0.004, R - 0.035),
        (hw, RR + 0.02), (hw - 0.02, RR - 0.004)]
WHEEL.lathe_x(tire, 28, "pneu")
WHEEL.lathe_x([(-hw + 0.02, RR - 0.012), (hw - 0.012, RR - 0.012)], 28, "aro_escuro")
WHEEL.lathe_x([(hw - 0.02, RR - 0.004), (hw - 0.006, RR - 0.008), (hw - 0.012, RR - 0.022),
               (hw - 0.03, RR - 0.03)], 28, "aro")
for k in range(5):                                       # 5 raios que se abrem em "Y" (10 pontas)
    a = 2 * math.pi * k / 5
    hub = (hw - 0.035, 0.075 * math.cos(a), 0.075 * math.sin(a))
    fork = (hw - 0.04, 0.13 * math.cos(a), 0.13 * math.sin(a))
    for off in (-0.17, 0.17):
        tip = (hw - 0.05, (RR - 0.026) * math.cos(a + off), (RR - 0.026) * math.sin(a + off))
        for p0, p1, w in ((hub, fork, 0.017), (fork, tip, 0.010)):
            mid = mul(add(p0, p1), 0.5); d = sub(p1, p0)
            tang = norm(cross((1, 0, 0), norm(d)))
            WHEEL.oriented_box(mid, (0.014, 0, 0), mul(norm(d), length(d) / 2 + 0.004), mul(tang, w), "aro")
WHEEL.lathe_x([(hw - 0.08, 0.0), (hw - 0.08, 0.085), (hw - 0.032, 0.085), (hw - 0.022, 0.055),
               (hw - 0.018, 0.0)], 20, "aro")
WHEEL.lathe_x([(hw - 0.0175, 0.0), (hw - 0.0175, 0.032), (hw - 0.014, 0.0)], 16, "aro_escuro")
WHEEL.lathe_x([(-0.03, 0.0), (-0.03, 0.19), (-0.005, 0.19), (-0.005, 0.0)], 24, "disco", smooth=False)
WHEEL.lathe_x([(-hw + 0.02, RR - 0.012), (-hw + 0.02, 0.0)], 16, "baixo")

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
    ("door_rf_dummy",    "chassis_dummy", (wy(FDOOR_Y[1]) * 0.985, FDOOR_Y[1], -0.05), None),
    ("door_lf_dummy",    "chassis_dummy", (-wy(FDOOR_Y[1]) * 0.985, FDOOR_Y[1], -0.05), None),
    ("door_rr_dummy",    "chassis_dummy", (wy(RDOOR_Y[1]) * 0.99, RDOOR_Y[1], -0.05), None),
    ("door_lr_dummy",    "chassis_dummy", (-wy(RDOOR_Y[1]) * 0.99, RDOOR_Y[1], -0.05), None),
    ("bonnet_dummy",     "chassis_dummy", (0, BONNET_Y[0], z_top(BONNET_Y[0])), None),
    ("boot_dummy",       "chassis_dummy", (0, BOOT_Y[1], z_top(BOOT_Y[1])), None),
    ("bump_front_dummy", "chassis_dummy", (0, 2.10, -0.20), None),
    ("bump_rear_dummy",  "chassis_dummy", (0, -2.10, -0.15), None),
    ("windscreen_dummy", "chassis_dummy", (0, 0.33, 0.55), None),
    ("exhaust_ok",       "chassis_dummy", EX_POS, "exhaust"),
    ("headlights",       "chassis_dummy", (0.68, 2.25, 0.13), None),
    ("taillights",       "chassis_dummy", (0.70, -2.29, 0.15), None),
    ("ped_frontseat",    "chassis_dummy", (0.38, -0.30, -0.10), None),
    ("ped_backseat",     "chassis_dummy", (0.38, -1.10, -0.10), None),
    ("exhaust",          "chassis_dummy", (0.48, -2.38, EX_POS[2]), None),
    ("engine",           "chassis_dummy", (0, 1.75, 0.05), None),
    ("petrolcap",        "chassis_dummy", (-wy(-1.75), -1.75, 0.22), None),
    ("ug_bonnet",        "chassis_dummy", (0, 1.50, z_top(1.50)), None),
    ("ug_boot",          "chassis_dummy", (0, -1.95, z_top(-1.95)), None),
    ("ug_spoiler",       "chassis_dummy", (0, -2.10, z_top(-2.10)), None),
    ("ug_roof",          "chassis_dummy", (0, -0.40, z_top(-0.40)), None),
    ("ug_nitro",         "chassis_dummy", (0, -1.90, 0.05), None),
    ("ug_wing_left",     "chassis_dummy", (-WMAX, 0.1, -0.33), None),
    ("ug_wing_right",    "chassis_dummy", (WMAX, 0.1, -0.33), None),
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
for y in (-1.95, -1.30, -0.65, 0.0, 0.65, 1.30, 1.95):
    for x in (-0.58, 0.58):
        spheres.append(((x, y, -0.14), 0.30))
for y in (-0.75, -0.25, 0.15):
    for x in (-0.44, 0.44):
        spheres.append(((x, y, 0.52), 0.29))
for x in (-0.46, 0.46):
    spheres.append(((x, 1.70, 0.0), 0.26))
    spheres.append(((x, -1.90, 0.12), 0.26))
lowest = min(c[2] - r for c, r in spheres)
assert lowest > GROUND + 0.12, lowest

def col_mesh():
    ys = [-L + 0.01, -2.22, -1.9, -1.5, -1.05, -0.55, 0.0, 0.55, 1.05, 1.5, 1.9, 2.22, L - 0.01]
    idx = [0, 2, 4, 6, 8, 8 + 4, 8 + 9, 8 + 16]
    secs = [[(section(y)[j][0], y, section(y)[j][1]) for j in idx] for y in ys]
    verts, faces = [], []
    def vid(p):
        verts.append(p); return len(verts) - 1
    grid = [[vid(p) for p in row] + [vid((-p[0], p[1], p[2])) for p in row] for row in secs]
    n = len(idx)
    for i in range(len(secs) - 1):
        for j in range(n - 1):
            a, b, c, d = grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]
            faces += [(a, b, c), (a, c, d)]
            a, b, c, d = grid[i][n + j], grid[i + 1][n + j], grid[i + 1][n + j + 1], grid[i][n + j + 1]
            faces += [(a, c, b), (a, d, c)]
    return verts, faces

def col3():
    verts, faces = col_mesh()
    boxes = [((-WMAX * 0.95, -L, -0.42), (WMAX * 0.95, L, 0.12))]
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
PREVIEW = {"pintura1": (176, 14, 20), "pintura2": (176, 14, 20)}   # vermelho (como na foto)
def write_obj(path):
    with open(path, "w") as f:
        f.write(f"# {NAME} - sedã de luxo (Z para cima)\nmtllib {NAME}.mtl\n")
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

#!/usr/bin/env python3
"""
Gera bagboxb.dff: reboque de motos (3 trilhos, eixo duplo) para substituir
o Baggage Trailer (ID 607 bagboxb) do GTA San Andreas.

- RenderWare 3.6.0.3 (0x1803FFFF), formato PC do GTA SA
- Materiais sem textura (cores), então o bagboxb.txd original pode ficar como está
- Chassi pintável: cor primária (60,255,0) e secundária (255,0,175)
- Colisão COL3 embutida no clump (obrigatória em veículos do SA)

Uso:  python3 gerar_reboque.py [nome_do_modelo]    (padrão: bagboxb)
"""
import math, struct, sys

NAME = sys.argv[1] if len(sys.argv) > 1 else "bagboxb"
RW = 0x1803FFFF

# ----------------------------------------------------------------- materiais
MATS = {
    "pintura1": (60, 255, 0),    # cor primária do veículo (chassi, cambão)
    "pintura2": (255, 0, 175),   # cor secundária (para-lamas)
    "aluminio": (178, 182, 188), # trilhos
    "metal":    (90, 92, 96),    # travessas, acoplador
    "preto":    (22, 22, 24),    # borrachas, macaco
    "pneu":     (28, 28, 28),
    "aro":      (205, 205, 210),
    "lanterna": (200, 10, 10),
    "refletor": (255, 120, 0),
    "placa":    (235, 235, 235),
}

class Mesh:
    def __init__(self, matnames):
        self.matnames = matnames
        self.v, self.n, self.uv, self.t = [], [], [], []

    def mat(self, name):
        return self.matnames.index(name)

    def quad(self, a, b, c, d, m):
        """quad em ordem anti-horária vista de fora (normal plana)"""
        nrm = norm(cross(sub(b, a), sub(c, a)))
        i = len(self.v)
        for p, uv in zip((a, b, c, d), ((0, 0), (1, 0), (1, 1), (0, 1))):
            self.v.append(p); self.n.append(nrm); self.uv.append(uv)
        self.t += [(i, i + 1, i + 2, m), (i, i + 2, i + 3, m)]

    def tri(self, a, b, c, m):
        nrm = norm(cross(sub(b, a), sub(c, a)))
        i = len(self.v)
        for p in (a, b, c):
            self.v.append(p); self.n.append(nrm); self.uv.append((0, 0))
        self.t.append((i, i + 1, i + 2, m))

    def box(self, x0, y0, z0, x1, y1, z1, mat, skip=()):
        m = self.mat(mat)
        P = lambda x, y, z: ((x0, x1)[x], (y0, y1)[y], (z0, z1)[z])
        faces = {
            "+x": (P(1,0,0), P(1,1,0), P(1,1,1), P(1,0,1)),
            "-x": (P(0,1,0), P(0,0,0), P(0,0,1), P(0,1,1)),
            "+y": (P(1,1,0), P(0,1,0), P(0,1,1), P(1,1,1)),
            "-y": (P(0,0,0), P(1,0,0), P(1,0,1), P(0,0,1)),
            "+z": (P(0,0,1), P(1,0,1), P(1,1,1), P(0,1,1)),
            "-z": (P(0,1,0), P(1,1,0), P(1,0,0), P(0,0,0)),
        }
        for k, f in faces.items():
            if k not in skip:
                self.quad(*f, m)

    def beam(self, p0, p1, w, h, mat):
        """viga retangular entre dois pontos (eixo qualquer no plano XY/Z)"""
        m = self.mat(mat)
        d = norm(sub(p1, p0))
        up = (0, 0, 1) if abs(d[2]) < 0.9 else (1, 0, 0)
        s = norm(cross(d, up)); u = cross(s, d)
        def c(p, a, b): return add(p, add(mul(s, a * w / 2), mul(u, b * h / 2)))
        r0 = [c(p0, a, b) for a, b in ((-1,-1),(1,-1),(1,1),(-1,1))]
        r1 = [c(p1, a, b) for a, b in ((-1,-1),(1,-1),(1,1),(-1,1))]
        for i in range(4):
            j = (i + 1) % 4
            self.quad(r0[i], r0[j], r1[j], r1[i], m)
        self.quad(r0[3], r0[2], r0[1], r0[0], m)
        self.quad(r1[0], r1[1], r1[2], r1[3], m)

    def cyl(self, c, axis, r, length, seg, mat, caps=True, cap_mat=None):
        """cilindro com laterais suaves; axis em 'x','y','z'"""
        m = self.mat(mat); mc = self.mat(cap_mat or mat)
        def P(ang, t):
            a, b = r * math.cos(ang), r * math.sin(ang)
            if axis == "x": return (c[0] + t, c[1] + a, c[2] + b)
            if axis == "y": return (c[0] + b, c[1] + t, c[2] + a)
            return (c[0] + a, c[1] + b, c[2] + t)
        def N(ang):
            a, b = math.cos(ang), math.sin(ang)
            return {"x": (0, a, b), "y": (b, 0, a), "z": (a, b, 0)}[axis]
        h = length / 2
        for k in range(seg):
            a0, a1 = 2 * math.pi * k / seg, 2 * math.pi * (k + 1) / seg
            i = len(self.v)
            for ang, t in ((a0, -h), (a1, -h), (a1, h), (a0, h)):
                self.v.append(P(ang, t)); self.n.append(N(ang)); self.uv.append((0, 0))
            self.t += [(i, i + 1, i + 2, m), (i, i + 2, i + 3, m)]
            if caps:
                self.tri(P(a0, h), P(a1, h), cap_center(c, axis, h), mc)
                self.tri(P(a1, -h), P(a0, -h), cap_center(c, axis, -h), mc)
        # garante que as laterais fiquem voltadas para fora
        for k in range(len(self.t) - seg * (4 if caps else 2), len(self.t)):
            a, b, cc, mm = self.t[k]
            fn = cross(sub(self.v[b], self.v[a]), sub(self.v[cc], self.v[a]))
            if dot(fn, self.n[a]) < 0:
                self.t[k] = (a, cc, b, mm)

def cap_center(c, axis, t):
    return {"x": (c[0] + t, c[1], c[2]), "y": (c[0], c[1] + t, c[2]),
            "z": (c[0], c[1], c[2] + t)}[axis]

def add(a, b): return (a[0]+b[0], a[1]+b[1], a[2]+b[2])
def sub(a, b): return (a[0]-b[0], a[1]-b[1], a[2]-b[2])
def mul(a, s): return (a[0]*s, a[1]*s, a[2]*s)
def dot(a, b): return a[0]*b[0] + a[1]*b[1] + a[2]*b[2]
def cross(a, b): return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])
def norm(a):
    l = math.sqrt(dot(a, a)) or 1.0
    return (a[0]/l, a[1]/l, a[2]/l)

# ------------------------------------------------------------- dimensões (m)
# X = direita, Y = frente, Z = cima. Origem no centro do veículo.
WHEEL_R, WHEEL_W = 0.26, 0.17
WHEEL_Z = -0.20                     # centro da roda -> chão em z = -0.46
WHEEL_X = 0.86
AXLE_F, AXLE_R = -0.05, -0.62       # eixo duplo (tandem)
FR_X, FR_Y0, FR_Y1 = 0.72, -1.55, 1.05  # quadro do chassi
FR_Z = 0.02                          # altura do topo do quadro
HITCH_Y = 2.15

# ------------------------------------------------------------------ chassi
chassis = Mesh(["pintura1", "pintura2", "aluminio", "metal", "preto",
                "lanterna", "refletor", "placa"])
C = chassis
t = 0.08  # tubo 80 mm
# longarinas e travessas do quadro
C.box(-FR_X, FR_Y0, FR_Z - t, -FR_X + t, FR_Y1, FR_Z, "pintura1")
C.box(FR_X - t, FR_Y0, FR_Z - t, FR_X, FR_Y1, FR_Z, "pintura1")
for y in (FR_Y0, -0.9, -0.33, 0.35, FR_Y1 - t):
    C.box(-FR_X + t, y, FR_Z - t, FR_X - t, y + t, FR_Z, "pintura1")
# longarina central
C.box(-0.04, FR_Y0, FR_Z - t, 0.04, FR_Y1, FR_Z, "pintura1")
# cambão em "A"
C.beam((-FR_X + 0.04, FR_Y1 - 0.04, FR_Z - t/2), (-0.05, HITCH_Y - 0.25, FR_Z - t/2), t, t, "pintura1")
C.beam((FR_X - 0.04, FR_Y1 - 0.04, FR_Z - t/2), (0.05, HITCH_Y - 0.25, FR_Z - t/2), t, t, "pintura1")
C.box(-0.05, FR_Y1, FR_Z - t, 0.05, HITCH_Y - 0.2, FR_Z, "pintura1")
# acoplador (engate)
C.box(-0.06, HITCH_Y - 0.25, FR_Z - 0.09, 0.06, HITCH_Y - 0.02, FR_Z + 0.03, "metal")
C.cyl((0, HITCH_Y - 0.06, FR_Z - 0.03), "z", 0.055, 0.07, 10, "metal")
C.box(-0.03, HITCH_Y - 0.22, FR_Z + 0.03, 0.03, HITCH_Y - 0.10, FR_Z + 0.06, "preto")  # alavanca
# macaco / roda de apoio
C.cyl((0.12, HITCH_Y - 0.55, FR_Z - 0.05), "z", 0.035, 0.42, 8, "metal")
C.cyl((0.12, HITCH_Y - 0.55, FR_Z + 0.18), "z", 0.025, 0.06, 6, "preto")
C.box(0.07, HITCH_Y - 0.58, FR_Z - 0.30, 0.17, HITCH_Y - 0.52, FR_Z - 0.24, "metal")
C.cyl((0.12, HITCH_Y - 0.55, FR_Z - 0.36), "x", 0.07, 0.05, 10, "preto", cap_mat="metal")

# 3 trilhos em "U" para as motos + calços dianteiros
RAILS = (-0.50, 0.0, 0.50)
RW_, RH = 0.20, 0.07
RY0, RY1 = FR_Y0 + 0.02, FR_Y1 - 0.02
for x in RAILS:
    z0 = FR_Z
    C.box(x - RW_/2, RY0, z0, x + RW_/2, RY1, z0 + 0.012, "aluminio")               # fundo
    C.box(x - RW_/2, RY0, z0, x - RW_/2 + 0.012, RY1, z0 + RH, "aluminio")          # aba esq
    C.box(x + RW_/2 - 0.012, RY0, z0, x + RW_/2, RY1, z0 + RH, "aluminio")          # aba dir
    # calço da roda dianteira (berço em "V" vertical)
    yc = RY1 - 0.05
    C.box(x - RW_/2, yc - 0.03, z0 + RH, x - RW_/2 + 0.025, yc, z0 + 0.42, "aluminio")
    C.box(x + RW_/2 - 0.025, yc - 0.03, z0 + RH, x + RW_/2, yc, z0 + 0.42, "aluminio")
    C.box(x - RW_/2, yc - 0.03, z0 + 0.40, x + RW_/2, yc, z0 + 0.43, "aluminio")
    C.beam((x, yc - 0.32, z0 + 0.02), (x, yc - 0.015, z0 + 0.30), 0.12, 0.02, "aluminio")
    # argolas de amarração (olhais)
    for yy in (RY0 + 0.25, yc - 0.55):
        for sx in (-1, 1):
            C.box(x + sx * (RW_/2 + 0.01) - 0.012, yy, z0 + 0.01,
                  x + sx * (RW_/2 + 0.01) + 0.012, yy + 0.05, z0 + 0.05, "metal")

# eixos e feixes de mola
for ay in (AXLE_F, AXLE_R):
    C.cyl((0, ay, WHEEL_Z), "x", 0.035, 2 * WHEEL_X - 0.18, 8, "metal")
    for sx in (-1, 1):
        xa, xb = sorted((sx * FR_X, sx * (FR_X - 0.04)))
        C.box(xa, ay - 0.30, WHEEL_Z - 0.03, xb, ay + 0.30, WHEEL_Z + 0.02, "preto")   # feixe de molas
        C.box(xa + 0.005, ay - 0.04, WHEEL_Z, xb - 0.005, ay + 0.04, FR_Z - t, "metal") # suporte

# para-lamas sobre o eixo duplo (cor secundária)
FL_Y0, FL_Y1 = AXLE_R - WHEEL_R - 0.10, AXLE_F + WHEEL_R + 0.10
FL_Z = WHEEL_Z + WHEEL_R + 0.06
for sx in (-1, 1):
    xi, xo = sorted((sx * (WHEEL_X - WHEEL_W/2 - 0.03), sx * (WHEEL_X + WHEEL_W/2 + 0.03)))
    C.box(xi, FL_Y0 + 0.10, FL_Z, xo, FL_Y1 - 0.10, FL_Z + 0.02, "pintura2")
    # pontas inclinadas
    C.quad((xo, FL_Y1 - 0.10, FL_Z + 0.02), (xi, FL_Y1 - 0.10, FL_Z + 0.02),
           (xi, FL_Y1, FL_Z - 0.10), (xo, FL_Y1, FL_Z - 0.10), C.mat("pintura2"))
    C.quad((xi, FL_Y1 - 0.10, FL_Z), (xo, FL_Y1 - 0.10, FL_Z),
           (xo, FL_Y1, FL_Z - 0.12), (xi, FL_Y1, FL_Z - 0.12), C.mat("pintura2"))
    C.quad((xi, FL_Y0 + 0.10, FL_Z + 0.02), (xo, FL_Y0 + 0.10, FL_Z + 0.02),
           (xo, FL_Y0, FL_Z - 0.10), (xi, FL_Y0, FL_Z - 0.10), C.mat("pintura2"))
    C.quad((xo, FL_Y0 + 0.10, FL_Z), (xi, FL_Y0 + 0.10, FL_Z),
           (xi, FL_Y0, FL_Z - 0.12), (xo, FL_Y0, FL_Z - 0.12), C.mat("pintura2"))
    # suporte do para-lama ao quadro
    xa, xb = sorted((sx * (FR_X - 0.01), sx * (WHEEL_X - WHEEL_W/2 - 0.03)))
    C.box(xa, -0.36, FL_Z - 0.05, xb, -0.30, FL_Z, "metal")
    # refletor lateral
    C.box(xo, AXLE_F + 0.12, FL_Z - 0.06, xo + 0.008, AXLE_F + 0.20, FL_Z - 0.02, "refletor")

# para-choque traseiro com lanternas e placa
C.box(-FR_X, FR_Y0 - 0.06, FR_Z - 0.16, FR_X, FR_Y0, FR_Z - 0.10, "pintura1")
for sx in (-1, 1):
    C.box(sx * FR_X - 0.04, FR_Y0 - 0.06, FR_Z - 0.16, sx * FR_X + 0.04, FR_Y0 - 0.01, FR_Z - t, "pintura1")
    x0, x1 = sorted((sx * (FR_X - 0.02), sx * (FR_X - 0.22)))
    C.box(x0, FR_Y0 - 0.12, FR_Z - 0.15, x1, FR_Y0 - 0.06, FR_Z - 0.07, "preto")
    C.box(x0 + 0.01, FR_Y0 - 0.125, FR_Z - 0.14, x1 - 0.01, FR_Y0 - 0.12, FR_Z - 0.08, "lanterna")
C.box(-0.17, FR_Y0 - 0.075, FR_Z - 0.20, 0.17, FR_Y0 - 0.06, FR_Z - 0.08, "placa")

# ------------------------------------------------------------------- roda
wheel = Mesh(["pneu", "aro", "metal"])
W = wheel
SEG = 16
W.cyl((0, 0, 0), "x", WHEEL_R, WHEEL_W, SEG, "pneu", caps=False)
# laterais do pneu (anel) + aro
def ring(mesh, x, r0, r1, outward, mat):
    m = mesh.mat(mat)
    for k in range(SEG):
        a0, a1 = 2 * math.pi * k / SEG, 2 * math.pi * (k + 1) / SEG
        p = lambda a, r: (x, r * math.cos(a), r * math.sin(a))
        if outward > 0:
            mesh.quad(p(a0, r0), p(a1, r0), p(a1, r1), p(a0, r1), m)
        else:
            mesh.quad(p(a1, r0), p(a0, r0), p(a0, r1), p(a1, r1), m)
for s in (-1, 1):
    ring(W, s * WHEEL_W / 2, WHEEL_R - 0.07, WHEEL_R, s, "pneu")
    ring(W, s * (WHEEL_W / 2 - 0.01), 0.07, WHEEL_R - 0.07, s, "aro")
# miolo interno do aro ligando as duas faces
W.cyl((0, 0, 0), "x", WHEEL_R - 0.07, WHEEL_W - 0.02, SEG, "aro", caps=False)
# cubo
W.cyl((0.0, 0, 0), "x", 0.07, WHEEL_W + 0.02, 10, "metal")
for k in range(5):  # parafusos
    a = 2 * math.pi * k / 5
    W.cyl((WHEEL_W/2 + 0.012, 0.045 * math.cos(a), 0.045 * math.sin(a)), "x", 0.009, 0.012, 6, "aro")


# ----------------------------------------------------- RenderWare: escrita
def chunk(typ, data, ver=RW):
    return struct.pack("<III", typ, len(data), ver) + data

def frame_ext(name):
    return chunk(0x03, chunk(0x0253F2FE, name.encode()))

IDENT = (1, 0, 0, 0, 1, 0, 0, 0, 1)
FRAMES = [  # nome, posição, pai
    (NAME,             (0, 0, 0), -1),
    ("chassis_dummy",  (0, 0, 0), 0),
    ("chassis",        (0, 0, 0), 1),
    ("wheel_rf_dummy", (WHEEL_X, AXLE_F, WHEEL_Z), 0),
    ("wheel",          (0, 0, 0), 3),
    ("wheel_lf_dummy", (-WHEEL_X, AXLE_F, WHEEL_Z), 0),
    ("wheel_rb_dummy", (WHEEL_X, AXLE_R, WHEEL_Z), 0),
    ("wheel_lb_dummy", (-WHEEL_X, AXLE_R, WHEEL_Z), 0),
    ("taillights",     (FR_X - 0.12, FR_Y0 - 0.13, FR_Z - 0.11), 0),
    ("trailer_attach", (0, HITCH_Y - 0.06, FR_Z - 0.03), 0),
    ("hookup",         (0, HITCH_Y - 0.06, FR_Z - 0.03), 0),
]

def frame_list():
    s = struct.pack("<I", len(FRAMES))
    for name, pos, parent in FRAMES:
        s += struct.pack("<9f3fiI", *IDENT, *pos, parent, 0)
    out = chunk(0x01, s)
    for name, _, _ in FRAMES:
        out += frame_ext(name)
    return chunk(0x0E, out)

def material(rgb):
    s = struct.pack("<I4BIIfff", 0, *rgb, 255, 0, 0, 1.0, 0.2, 1.0)
    return chunk(0x07, chunk(0x01, s) + chunk(0x03, b""))

def geometry(mesh):
    flags = 0x02 | 0x04 | 0x10 | 0x20 | 0x40   # pos, textured, normals, light, modulate
    nv, nt = len(mesh.v), len(mesh.t)
    s = struct.pack("<IIII", flags | (1 << 16), nt, nv, 1)
    for u, v in mesh.uv:
        s += struct.pack("<2f", u, v)
    for a, b, c, m in mesh.t:
        s += struct.pack("<4H", b, a, m, c)
    xs = [p[0] for p in mesh.v]; ys = [p[1] for p in mesh.v]; zs = [p[2] for p in mesh.v]
    ctr = ((max(xs)+min(xs))/2, (max(ys)+min(ys))/2, (max(zs)+min(zs))/2)
    rad = max(math.dist(ctr, p) for p in mesh.v)
    s += struct.pack("<4fII", *ctr, rad, 1, 1)
    for p in mesh.v: s += struct.pack("<3f", *p)
    for n in mesh.n: s += struct.pack("<3f", *n)
    mats = struct.pack("<I", len(mesh.matnames)) + struct.pack("<i", -1) * len(mesh.matnames)
    matlist = chunk(0x08, chunk(0x01, mats) + b"".join(material(MATS[m]) for m in mesh.matnames))
    # Bin Mesh PLG (lista de triângulos, um split por material)
    splits = []
    for mi in range(len(mesh.matnames)):
        idx = [i for a, b, c, m in mesh.t if m == mi for i in (a, b, c)]
        if idx: splits.append((mi, idx))
    bm = struct.pack("<III", 0, len(splits), sum(len(i) for _, i in splits))
    for mi, idx in splits:
        bm += struct.pack("<II", len(idx), mi) + struct.pack(f"<{len(idx)}I", *idx)
    ext = chunk(0x03, chunk(0x050E, bm))
    return chunk(0x0F, chunk(0x01, s) + matlist + ext)

def atomic(frame, geo):
    return chunk(0x14, chunk(0x01, struct.pack("<4I", frame, geo, 5, 0)) + chunk(0x03, b""))

# ------------------------------------------------------- colisão COL3
SURF = 63  # material de superfície "carro"
def col3():
    boxes = [
        ((-FR_X, FR_Y0 - 0.13, FR_Z - 0.20), (FR_X, FR_Y1, FR_Z + 0.08)),          # plataforma
        ((-0.10, FR_Y1, FR_Z - 0.10), (0.10, HITCH_Y, FR_Z + 0.06)),               # cambão
        ((-WHEEL_X - 0.12, FL_Y0, FL_Z - 0.14), (-FR_X, FL_Y1, FL_Z + 0.03)),      # para-lama E
        ((FR_X, FL_Y0, FL_Z - 0.14), (WHEEL_X + 0.12, FL_Y1, FL_Z + 0.03)),        # para-lama D
    ]
    for x in RAILS:                                                               # calços
        boxes.append(((x - RW_/2, RY1 - 0.08, FR_Z), (x + RW_/2, RY1, FR_Z + 0.43)))
    mn = [min(b[0][i] for b in boxes) for i in range(3)]
    mx = [max(b[1][i] for b in boxes) for i in range(3)]
    mn[2] = min(mn[2], WHEEL_Z - WHEEL_R)
    ctr = [(a + b) / 2 for a, b in zip(mn, mx)]
    rad = math.dist(ctr, mx)
    body = b""
    off_boxes = 116 + len(body)
    for a, b in boxes:
        body += struct.pack("<6f4B", *a, *b, SURF, 0, 0, 0)
    end = 116 + len(body)
    hdr = struct.pack("<HHHBxIIIIIII", 0, len(boxes), 0, 0, 2,
                      116, off_boxes, 0, end, end, 0)
    hdr += struct.pack("<III", 0, end, end)
    nm = NAME.encode()[:21].ljust(22, b"\0")
    data = nm + struct.pack("<H", 0) + struct.pack("<10f", *mn, *mx, *ctr, rad) + hdr + body
    return b"COL3" + struct.pack("<I", len(data)) + data

def clump():
    geos = [chassis, wheel]
    out = chunk(0x01, struct.pack("<III", 2, 0, 0))
    out += frame_list()
    out += chunk(0x1A, chunk(0x01, struct.pack("<I", len(geos))) + b"".join(geometry(g) for g in geos))
    out += atomic(2, 0)   # chassis
    out += atomic(4, 1)   # wheel
    out += chunk(0x03, chunk(0x0253F2FA, col3()))
    return chunk(0x10, out)

def write_obj(path):
    with open(path, "w") as f:
        f.write(f"# {NAME} - reboque de motos (Z para cima)\nmtllib {NAME}.mtl\n")
        base = 1
        parts = [("chassis", chassis, (0, 0, 0), 1)]
        for nm, pos, _ in FRAMES:
            if nm.startswith("wheel_") and nm.endswith("_dummy"):
                parts.append((nm[:-6], wheel, pos, -1 if pos[0] < 0 else 1))
        for nm, m, off, sx in parts:
            f.write(f"o {nm}\n")
            for p in m.v: f.write("v %.5f %.5f %.5f\n" % (p[0] * sx + off[0], p[1] + off[1], p[2] + off[2]))
            for n in m.n: f.write("vn %.5f %.5f %.5f\n" % (n[0] * sx, n[1], n[2]))
            cur = None
            for a, b, c, mi in m.t:
                if mi != cur:
                    cur = mi; f.write(f"usemtl {m.matnames[mi]}\n")
                tri = (a, b, c) if sx > 0 else (a, c, b)
                f.write("f " + " ".join(f"{base+i}//{base+i}" for i in tri) + "\n")
            base += len(m.v)
    with open(path[:-4] + ".mtl", "w") as f:
        for k, (r, g, b) in MATS.items():
            f.write(f"newmtl {k}\nKd {r/255:.3f} {g/255:.3f} {b/255:.3f}\n\n")

if __name__ == "__main__":
    data = clump()
    with open(f"{NAME}.dff", "wb") as f:
        f.write(data)
    write_obj(f"{NAME}.obj")
    print(f"{NAME}.dff: {len(data)} bytes | chassi {len(chassis.v)} vért/{len(chassis.t)} tris"
          f" | roda {len(wheel.v)} vért/{len(wheel.t)} tris")

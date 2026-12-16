#!/usr/bin/env python3
"""
Variante "EVO IX" (estilo Lancer Evolution VIII/IX preparado): carroceria mais
quadrada, capo com respiro central, para-choque com entrada grande e splitter
com canards, asa alta preta e rodas prata de 6 raios com porcas verde-agua.

Reaproveita o gerador do EVO XI (../../evo11/tools/build_evo11.py): troca as
tabelas de perfil, os detalhes e a roda. Saidas em ../build:
  evo9.dff, evo9.txd, evo9.obj/.mtl
Uso: python3 build_evo9.py
"""
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "evo11", "tools"))
import build_evo11 as B  # noqa: E402

from build_evo11 import Mesh, box, oriented_box, interp, cylinder  # noqa: E402

# --- materiais extras -------------------------------------------------------
for name, rgba in (("silver", (178, 180, 184, 255)), ("teal", (20, 200, 170, 255)),
                   ("sunstrip", (8, 8, 10, 255)), ("gunmetal", (70, 72, 76, 255))):
    B.MATERIALS.append((name, rgba, None))
    B.M[name] = len(B.MATERIALS) - 1
M = B.M

# --- proporcoes (Evo IX: 4,49 m x 1,80 m x 1,40 m, entre-eixos 2,625 m) -----
B.FRONT, B.REAR = 2.25, -2.25
B.AXLE_F, B.AXLE_R = 1.33, -1.295
B.TRACK = 0.79
B.WHEEL_R = 0.33
B.WHEEL_W = 0.255
B.ARCH_R = 0.385
FRONT, REAR, AXLE_F, AXLE_R = B.FRONT, B.REAR, B.AXLE_F, B.AXLE_R

B.TOP = [(2.25, 0.60), (2.19, 0.72), (2.08, 0.79), (1.60, 0.85), (0.95, 0.90),
         (0.90, 0.93), (0.25, 1.36), (0.08, 1.40), (-0.75, 1.40), (-0.92, 1.35),
         (-1.42, 1.06), (-1.60, 1.075), (-2.12, 1.075), (-2.25, 1.00)]
B.BELT = [(2.25, 0.56), (2.17, 0.68), (1.95, 0.75), (0.95, 0.85), (-1.45, 0.93),
          (-2.15, 0.96), (-2.25, 0.91)]
# para-lamas alargados nos eixos (bolhas de alargador)
B.HALFW = [(2.25, 0.80), (2.18, 0.875), (2.05, 0.895), (1.70, 0.905), (1.33, 0.915),
           (0.95, 0.895), (0.0, 0.885), (-0.90, 0.89), (-1.295, 0.915), (-1.75, 0.905),
           (-2.12, 0.885), (-2.25, 0.83)]
B.BOTTOM = [(2.25, 0.20), (2.17, 0.12), (1.95, 0.15), (-1.90, 0.18), (-2.15, 0.22),
            (-2.25, 0.30)]
B.CABIN = [(0.92, 0.0), (0.22, 1.0), (-0.80, 1.0), (-1.42, 0.0)]


def cabin_factor(y):
    if y > 0.92 or y < -1.42:
        return 0.0
    return interp(y, B.CABIN)


def seg_material(j, y):
    c = cabin_factor(y)
    if j <= 2:
        return M["black"]
    if j == 6:
        if -1.36 < y < 0.86 and c > 0.02:
            if -0.40 < y < -0.28:
                return M["black"]            # coluna B
            if -1.10 < y < -1.04:
                return M["black"]            # divisao do quebra-vento traseiro
            return M["glass"]
        return M["paint1"]
    if j in (7, 8):
        if 0.66 < y < 0.86 and j == 8:
            return M["glass"]
        if 0.62 < y < 0.70:
            return M["sunstrip"]             # faixa escura no topo do para-brisa
        if 0.26 < y < 0.86:
            return M["glass"]
        if -1.38 < y < -0.88:
            return M["glass"]
    return M["paint1"]


B.cabin_factor = cabin_factor
B.seg_material = seg_material
surface_top_z = B.surface_top_z


def front_surface_y(x):
    w_cap = interp(FRONT, B.HALFW) * 0.975
    if x <= w_cap:
        return FRONT
    w2 = interp(2.18, B.HALFW)
    return FRONT - (x - w_cap) / (w2 - w_cap) * 0.07


# --- detalhes ----------------------------------------------------------------
def strip(mesh, x0, x1, z0, z1, h0, h1, mat, sx, n=8, depth=(-0.012, 0.014)):
    """Faixa que acompanha a frente/canto da carroceria (farois, frisos)."""
    for k in range(n):
        t0, t1 = k / n, (k + 1) / n
        pts = []
        for t in (t0, t1):
            x = x0 + (x1 - x0) * t
            pts.append((x, front_surface_y(x), z0 + (z1 - z0) * t))
        (xa, ya, za), (xb, yb, zb) = pts
        nx, ny = (yb - ya), -(xb - xa)
        ln = math.hypot(nx, ny)
        nx, ny = nx / ln, ny / ln
        if ny < 0:
            nx, ny = -nx, -ny
        h = h0 + (h1 - h0) * (t0 + t1) / 2
        c = []
        for zoff in (-h / 2, h / 2):
            for (x, y, z), off in (((xa, ya, za), depth[0]), ((xb, yb, zb), depth[0]),
                                   ((xb, yb, zb), depth[1]), ((xa, ya, za), depth[1])):
                c.append((sx * (x + nx * off), y + ny * off, z + zoff))
        oriented_box(mesh, c, mat)


def front_details(mesh):
    yf = FRONT + 0.004
    # grade superior (pequena, com friso)
    box(mesh, -0.30, 0.30, FRONT - 0.03, yf + 0.010, 0.50, 0.58, M["black"])
    # entrada grande inferior em trapezio
    oriented_box(mesh, [(-0.52, FRONT - 0.04, 0.20), (0.52, FRONT - 0.04, 0.20),
                        (0.52, yf + 0.014, 0.20), (-0.52, yf + 0.014, 0.20),
                        (-0.44, FRONT - 0.04, 0.47), (0.44, FRONT - 0.04, 0.47),
                        (0.44, yf + 0.014, 0.47), (-0.44, yf + 0.014, 0.47)], M["black"])
    box(mesh, -0.42, 0.42, FRONT - 0.02, yf + 0.018, 0.24, 0.42, M["intercooler"])
    # entradas laterais (milha)
    for sx in (-1, 1):
        xa, xb = sorted((sx * 0.58, sx * 0.76))
        box(mesh, xa, xb, FRONT - 0.04, yf + 0.010, 0.24, 0.37, M["black"])
    # placa deslocada para a esquerda (como na foto)
    box(mesh, -0.76, -0.50, FRONT - 0.02, yf + 0.03, 0.40, 0.50, M["plate"])
    # farois trapezoidais no canto
    for sx, mat in ((-1, M["headlight_l"]), (1, M["headlight_r"])):
        strip(mesh, 0.34, 0.86, 0.60, 0.665, 0.11, 0.075, mat, sx)
        strip(mesh, 0.32, 0.87, 0.60, 0.665, 0.13, 0.09, M["black"], sx,
              depth=(-0.016, 0.006))
    # splitter + canards
    box(mesh, -0.88, 0.88, FRONT - 0.30, FRONT + 0.09, 0.105, 0.13, M["carbon"])
    for sx in (-1, 1):
        for z in (0.30, 0.40):
            xa, xb = sorted((sx * 0.76, sx * 0.88))
            oriented_box(mesh, [(xa, FRONT - 0.10, z), (xb, FRONT - 0.10, z - 0.04),
                                (xb, FRONT + 0.02, z - 0.04), (xa, FRONT + 0.02, z),
                                (xa, FRONT - 0.10, z + 0.015), (xb, FRONT - 0.10, z - 0.025),
                                (xb, FRONT + 0.02, z - 0.025), (xa, FRONT + 0.02, z + 0.015)],
                         M["carbon"])


def hood_details(mesh):
    # respiro central grande no capo
    def on_hood(x, y, dz):
        return (x, y, surface_top_z(x, y) - 0.012 + dz)
    x0, x1, y0, y1 = 0.34, 0.34, 1.42, 1.82
    c = [on_hood(-0.34, y0, 0), on_hood(0.34, y0, 0), on_hood(0.28, y1, 0), on_hood(-0.28, y1, 0),
         on_hood(-0.34, y0, 0.032), on_hood(0.34, y0, 0.032), on_hood(0.28, y1, 0.032),
         on_hood(-0.28, y1, 0.032)]
    oriented_box(mesh, c, M["black"])
    for k in range(4):
        y = y0 + 0.06 + k * 0.08
        w = 0.32 - 0.015 * k
        oriented_box(mesh, [on_hood(-w, y, 0.03), on_hood(w, y, 0.03), on_hood(w, y + 0.015, 0.03),
                            on_hood(-w, y + 0.015, 0.03), on_hood(-w, y, 0.042), on_hood(w, y, 0.042),
                            on_hood(w, y + 0.015, 0.042), on_hood(-w, y + 0.015, 0.042)],
                     M["paint1"])
    # tomada de ar central pequena (scoop) a frente do respiro
    oriented_box(mesh, [on_hood(-0.16, 1.88, 0), on_hood(0.16, 1.88, 0), on_hood(0.16, 2.02, 0),
                        on_hood(-0.16, 2.02, 0), on_hood(-0.16, 1.88, 0.02), on_hood(0.16, 1.88, 0.02),
                        on_hood(0.16, 2.02, 0.005), on_hood(-0.16, 2.02, 0.005)], M["black"])


def rear_details(mesh):
    yr = REAR - 0.004
    for sx, mat in ((-1, M["taillight_l"]), (1, M["taillight_r"])):
        xa, xb = sorted((sx * 0.42, sx * 0.80))
        box(mesh, xa, xb, yr - 0.016, REAR + 0.05, 0.76, 0.93, M["redlens"])
        xa, xb = sorted((sx * 0.48, sx * 0.76))
        box(mesh, xa, xb, yr - 0.028, REAR + 0.04, 0.80, 0.89, mat)
    box(mesh, -0.42, 0.42, yr - 0.012, REAR + 0.05, 0.84, 0.90, M["paint1"])
    box(mesh, -0.26, 0.26, yr - 0.02, REAR + 0.05, 0.58, 0.71, M["plate"])
    box(mesh, -0.82, 0.82, REAR - 0.06, REAR + 0.30, 0.14, 0.27, M["carbon"])
    for k in range(5):
        x = -0.40 + k * 0.2
        box(mesh, x - 0.012, x + 0.012, REAR - 0.07, REAR + 0.25, 0.13, 0.27, M["black"])
    cylinder(mesh, (0.55, REAR - 0.02, 0.22), 0.055, 0.18, axis="y", mat=M["chrome"], seg=14)


def wing(mesh):
    # asa alta preta em pilares (estilo GT)
    for sx in (-1, 1):
        x = sx * 0.52
        zb = surface_top_z(x, -2.00) - 0.02
        box(mesh, x - 0.018, x + 0.018, -2.10, -1.92, zb, 1.42, M["carbon"])
    y_front, chord, z0, xw = -1.92, 0.30, 1.42, 0.86
    c = [(-xw, y_front, z0 - 0.01), (xw, y_front, z0 - 0.01),
         (xw, y_front - chord, z0 + 0.05), (-xw, y_front - chord, z0 + 0.05),
         (-xw, y_front, z0 + 0.02), (xw, y_front, z0 + 0.02),
         (xw, y_front - chord, z0 + 0.085), (-xw, y_front - chord, z0 + 0.085)]
    oriented_box(mesh, c, M["carbon"])
    for sx in (-1, 1):
        x = sx * 0.87
        box(mesh, x - 0.01, x + 0.01, -2.24, -1.94, 1.38, 1.51, M["carbon"])


def side_details(mesh):
    for sx in (-1, 1):
        y0, y1 = AXLE_R + B.ARCH_R + 0.02, AXLE_F - B.ARCH_R - 0.02
        xa, xb = sorted((sx * 0.84, sx * 0.94))
        box(mesh, xa, xb, y0, y1, 0.11, 0.21, M["carbon"])
        # retrovisor na cor da carroceria
        xs = sorted((sx * 0.84, sx * 1.00))
        box(mesh, xs[0], xs[1], 0.68, 0.80, 0.91, 1.00, M["paint1"])
        box(mesh, *sorted((sx * 0.80, sx * 0.86)), 0.72, 0.79, 0.85, 0.93, M["black"])
        # macanetas
        for y in (0.12, -0.72):
            x = sx * (interp(y, B.HALFW) * 0.985 + 0.006)
            xa, xb = sorted((x - 0.01 * sx, x + 0.012 * sx))
            box(mesh, xa, xb, y - 0.13, y, 0.78, 0.81, M["black"])
    x = -(interp(-1.55, B.HALFW) * 0.985 + 0.004)
    box(mesh, x - 0.008, x + 0.002, -1.70, -1.55, 0.74, 0.84, M["black"])


def wheel_mesh():
    """Roda prata de 6 raios (estilo forjada) com porcas e centro verde-agua."""
    m = Mesh()
    seg = 28
    R, W = B.WHEEL_R, B.WHEEL_W
    rim_r = 0.235
    prof = [(-W / 2, rim_r), (-W / 2, R - 0.035), (-W / 2 + 0.03, R - 0.008), (-W / 2 + 0.06, R),
            (W / 2 - 0.06, R), (W / 2 - 0.03, R - 0.008), (W / 2, R - 0.035), (W / 2, rim_r)]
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
        fx = sx * (W / 2 - 0.02)
        out = lambda p, sx=sx: np.array([sx, 0.0, 0.0])
        # fundo do aro (barril) prata escuro
        disc = [(sx * 0.02, (rim_r - 0.005) * math.cos(2 * math.pi * i / 24),
                 (rim_r - 0.005) * math.sin(2 * math.pi * i / 24)) for i in range(24)] + [(sx * 0.02, 0, 0)]
        m.add_part(disc, [(24, i, (i + 1) % 24) for i in range(24)], M["gunmetal"], smooth=False, outward=out)
        # borda (lip) prata
        rv, rf = [], []
        for i in range(seg):
            a = 2 * math.pi * i / seg
            for rr in (rim_r - 0.022, rim_r + 0.004):
                rv.append((fx, rr * math.cos(a), rr * math.sin(a)))
        for i in range(seg):
            j = (i + 1) % seg
            rf.append((2 * i, 2 * j, 2 * j + 1, 2 * i + 1))
        m.add_part(rv, rf, M["silver"], smooth=False, outward=out)
        # cubo prata
        hub = [(fx, 0.075 * math.cos(2 * math.pi * i / 18), 0.075 * math.sin(2 * math.pi * i / 18))
               for i in range(18)] + [(fx + sx * 0.008, 0.0, 0.0)]
        m.add_part(hub, [(18, i, (i + 1) % 18) for i in range(18)], M["silver"], smooth=False, outward=out)
        # 6 raios largos e retos
        for k in range(6):
            a = 2 * math.pi * k / 6
            d = np.array([0, math.cos(a), math.sin(a)])
            t = np.array([0, -math.sin(a), math.cos(a)])
            p_in = np.array([fx, 0, 0]) + d * 0.06
            p_out = np.array([fx, 0, 0]) + d * (rim_r - 0.015)
            top = [p_in - t * 0.032, p_out - t * 0.022, p_out + t * 0.022, p_in + t * 0.032]
            # raio "afunda" para dentro em direcao ao aro (concavo)
            top[1] = top[1] - np.array([sx * 0.025, 0, 0])
            top[2] = top[2] - np.array([sx * 0.025, 0, 0])
            bot = [p - np.array([sx * 0.02, 0, 0]) for p in top]
            oriented_box(m, [tuple(p) for p in bot + top], M["silver"])
        # porcas verde-agua (5) e tampa central
        for k in range(5):
            a = 2 * math.pi * k / 5 + 0.3
            cy, cz = 0.045 * math.cos(a), 0.045 * math.sin(a)
            xa, xb = sorted((fx, fx + sx * 0.02))
            box(m, xa, xb, cy - 0.009, cy + 0.009, cz - 0.009, cz + 0.009, M["teal"])
        xa, xb = sorted((fx, fx + sx * 0.016))
        box(m, xa, xb, -0.02, 0.02, -0.02, 0.02, M["teal"])
        # pinca de freio
        box(m, *sorted((sx * 0.03, sx * 0.075)), -0.06, 0.06, 0.12, 0.20, M["gunmetal"])
    return m


# --- montagem ---------------------------------------------------------------
def main():
    out = os.path.join(HERE, "..", "build")
    os.makedirs(out, exist_ok=True)
    ZS = -0.60
    chassis = Mesh()
    B.body_mesh(chassis)
    front_details(chassis)
    hood_details(chassis)
    rear_details(chassis)
    wing(chassis)
    side_details(chassis)
    B.wheel_wells(chassis)
    chassis = chassis.translated(0, 0, ZS)

    vlo = Mesh()
    B.body_mesh(vlo, nstations=18, simple=True)
    box(vlo, -0.86, 0.86, -2.22, -1.92, 1.42, 1.48, M["carbon"])
    vlo = vlo.translated(0, 0, ZS)

    wheel = wheel_mesh()
    wz = B.WHEEL_R + ZS
    frames = [B.Frame("evo9", -1)]

    def add(name, parent, pos=(0, 0, 0)):
        frames.append(B.Frame(name, parent, pos))
        return len(frames) - 1

    T = B.TRACK
    ch_d = add("chassis_dummy", 0)
    ch = add("chassis", ch_d)
    ch_vlo = add("chassis_vlo", ch_d)
    wrf = add("wheel_rf_dummy", 0, (T, AXLE_F, wz))
    wrf_w = add("wheel", wrf)
    add("wheel_rm_dummy", 0, (T, 0.0, wz))
    add("wheel_rb_dummy", 0, (T, AXLE_R, wz))
    wlf = add("wheel_lf_dummy", 0, (-T, AXLE_F, wz))
    wlf_w = add("wheel", wlf)
    add("wheel_lm_dummy", 0, (-T, 0.0, wz))
    add("wheel_lb_dummy", 0, (-T, AXLE_R, wz))
    for nm, pos in (("door_rf_dummy", (0.89, 0.95, 0.30 + ZS)),
                    ("door_rr_dummy", (0.89, -0.34, 0.30 + ZS)),
                    ("door_lf_dummy", (-0.89, 0.95, 0.30 + ZS)),
                    ("door_lr_dummy", (-0.89, -0.34, 0.30 + ZS)),
                    ("bump_front_dummy", (0.0, 2.15, 0.38 + ZS)),
                    ("bump_rear_dummy", (0.0, -2.15, 0.42 + ZS)),
                    ("wing_rf_dummy", (0.86, 1.75, 0.72 + ZS)),
                    ("wing_lf_dummy", (-0.86, 1.75, 0.72 + ZS)),
                    ("bonnet_dummy", (0.0, 0.95, 0.90 + ZS)),
                    ("boot_dummy", (0.0, -1.45, 1.06 + ZS)),
                    ("windscreen_dummy", (0.0, 0.90, 0.93 + ZS))):
        add(nm, ch_d, pos)
    for nm, pos in (("ped_frontseat", (0.40, -0.12, 0.58 + ZS)),
                    ("ped_backseat", (0.40, -0.98, 0.60 + ZS)),
                    ("headlights", (0.62, 2.18, 0.63 + ZS)),
                    ("taillights", (0.62, -2.26, 0.85 + ZS)),
                    ("exhaust", (0.55, -2.32, 0.22 + ZS)),
                    ("engine", (0.0, 1.60, 0.62 + ZS)),
                    ("petrolcap", (-0.92, -1.62, 0.79 + ZS)),
                    ("hookup", (0.0, -2.35, 0.38 + ZS)),
                    ("ped_arm", (-0.35, 0.05, 0.83 + ZS))):
        add(nm, ch_d, pos)

    col = B.build_collision("evo9", 0, ZS)
    B.write_dff(os.path.join(out, "evo9.dff"), frames,
                [(ch, 0), (ch_vlo, 1), (wrf_w, 2), (wlf_w, 3)], [chassis, vlo, wheel, wheel], col)
    B.write_txd(os.path.join(out, "evo9.txd"))
    parts = [("chassis", chassis)]
    for nm, (x, y) in (("wheel_rf", (T, AXLE_F)), ("wheel_lf", (-T, AXLE_F)),
                       ("wheel_rb", (T, AXLE_R)), ("wheel_lb", (-T, AXLE_R))):
        parts.append((nm, wheel.translated(x, y, wz)))
    B.write_obj(os.path.join(out, "evo9.obj"), parts)
    print("chassis: %d verts, %d tris" % (len(chassis.v), len(chassis.f)))
    print("wheel: %d verts, %d tris" % (len(wheel.v), len(wheel.f)))
    print("ok ->", os.path.normpath(out))


if __name__ == "__main__":
    main()

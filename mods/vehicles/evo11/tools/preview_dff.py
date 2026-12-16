#!/usr/bin/env python3
"""
Le um .dff (RW 3.x) de forma independente, valida a estrutura e renderiza uma
previa PNG (rasterizador simples com z-buffer). Cor primaria trocada por vermelho.
Uso: python3 preview_dff.py arquivo.dff saida.png
"""
import math
import struct
import sys

import numpy as np
from PIL import Image

PAINT = {(60, 255, 0): (200, 12, 18), (255, 0, 175): (40, 40, 40)}
LIGHTS = {(255, 175, 0), (0, 255, 200)}
TAILS = {(185, 255, 0), (255, 60, 0)}  # nucleo da lanterna (acende no jogo)


def chunks(buf, off, end):
    while off + 12 <= end:
        t, size, ver = struct.unpack_from("<III", buf, off)
        yield t, off + 12, size, ver
        off += 12 + size


def read_geometry(buf, off, size):
    g = {}
    it = list(chunks(buf, off, off + size))
    t, o, s, _ = it[0]
    assert t == 1
    fmt, nt, nv, nm = struct.unpack_from("<IIII", buf, o)
    p = o + 16
    flags = fmt & 0xFFFF
    nuv = (fmt >> 16) & 0xFF or (1 if flags & 4 else 0)
    if flags & 8:
        p += 4 * nv
    p += 8 * nv * nuv
    tris = np.frombuffer(buf, dtype="<u2", count=nt * 4, offset=p).reshape(nt, 4)
    p += 8 * nt
    p += 16
    has_v, has_n = struct.unpack_from("<II", buf, p)
    p += 8
    verts = np.frombuffer(buf, dtype="<f4", count=nv * 3, offset=p).reshape(nv, 3).astype(np.float64)
    p += 12 * nv
    if has_n:
        p += 12 * nv
    assert p == o + s, "struct da geometria com tamanho inesperado"
    g["v"] = verts
    g["tri"] = np.stack([tris[:, 1], tris[:, 0], tris[:, 3]], axis=1)
    g["mat"] = tris[:, 2]
    # materiais
    t, o, s, _ = it[1]
    assert t == 8
    mats = []
    for t2, o2, s2, _ in chunks(buf, o, o + s):
        if t2 == 7:
            ms = list(chunks(buf, o2, o2 + s2))[0]
            r, gg, b, a = struct.unpack_from("<4B", buf, ms[1] + 4)
            mats.append((r, gg, b, a))
    g["mats"] = mats
    assert int(g["mat"].max()) < len(mats)
    assert int(g["tri"].max()) < nv
    return g


def read_dff(path):
    buf = open(path, "rb").read()
    t, o, s, ver = next(chunks(buf, 0, len(buf)))
    assert t == 0x10 and o + s == len(buf), "clump invalido"
    frames, names, geoms, atomics, col = [], [], [], [], None
    for t, co, cs, _ in chunks(buf, o, o + s):
        if t == 0xE:
            sub = list(chunks(buf, co, co + cs))
            n = struct.unpack_from("<I", buf, sub[0][1])[0]
            for i in range(n):
                vals = struct.unpack_from("<12fiI", buf, sub[0][1] + 4 + 56 * i)
                frames.append((np.array(vals[9:12]), vals[12]))
            for (_, eo, es, _) in sub[1:]:
                nm = b""
                for (t3, o3, s3, _) in chunks(buf, eo, eo + es):
                    if t3 == 0x253F2FE:
                        nm = buf[o3:o3 + s3]
                names.append(nm.decode())
        elif t == 0x1A:
            for (t2, o2, s2, _) in chunks(buf, co, co + cs):
                if t2 == 0xF:
                    geoms.append(read_geometry(buf, o2, s2))
        elif t == 0x14:
            st = list(chunks(buf, co, co + cs))[0]
            atomics.append(struct.unpack_from("<II", buf, st[1]))
        elif t == 0x3:
            for (t2, o2, s2, _) in chunks(buf, co, co + cs):
                if t2 == 0x253F2FA:
                    col = buf[o2:o2 + s2]
    return frames, names, geoms, atomics, col


def world_pos(frames, i):
    p = np.zeros(3)
    while i >= 0:
        p = p + frames[i][0]
        i = frames[i][1]
    return p


def render(tris_world, colors, out, view, size=(1280, 720)):
    W, H = size
    az, el = view
    ca, sa = math.cos(az), math.sin(az)
    ce, se = math.cos(el), math.sin(el)
    # camera: gira em Z (azimute) e inclina (elevacao)
    R = np.array([[ca, sa, 0], [-sa * se, ca * se, ce], [-sa * ce, ca * ce, -se]])
    # R linhas: eixo x da tela, eixo y da tela, direcao de profundidade
    T = tris_world @ R.T
    allp = T.reshape(-1, 3)
    mn, mx = allp.min(0), allp.max(0)
    scale = 0.85 * min(W / (mx[0] - mn[0]), H / (mx[1] - mn[1]))
    cx, cy = (mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2
    sx = (T[..., 0] - cx) * scale + W / 2
    sy = H / 2 - (T[..., 1] - cy) * scale
    depth = T[..., 2]
    img = np.zeros((H, W, 3), dtype=np.float64)
    img[:] = (235, 235, 238)
    zb = np.full((H, W), np.inf)
    light = np.array([0.4, -0.5, 0.75])
    light /= np.linalg.norm(light)
    view_dir = R[2]
    for i in range(len(T)):
        a, b, c = tris_world[i]
        n = np.cross(b - a, c - a)
        ln = np.linalg.norm(n)
        if ln == 0:
            continue
        n /= ln
        if np.dot(n, view_dir) > 0:      # face de costas (backface culling)
            continue
        shade = 0.35 + 0.65 * max(0.0, float(np.dot(n, light)))
        col = np.array(colors[i]) * shade
        xs, ys, zs = sx[i], sy[i], depth[i]
        x0, x1 = int(max(0, math.floor(xs.min()))), int(min(W - 1, math.ceil(xs.max())))
        y0, y1 = int(max(0, math.floor(ys.min()))), int(min(H - 1, math.ceil(ys.max())))
        if x1 < x0 or y1 < y0:
            continue
        px, py = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        d = (ys[1] - ys[2]) * (xs[0] - xs[2]) + (xs[2] - xs[1]) * (ys[0] - ys[2])
        if abs(d) < 1e-12:
            continue
        w0 = ((ys[1] - ys[2]) * (px - xs[2]) + (xs[2] - xs[1]) * (py - ys[2])) / d
        w1 = ((ys[2] - ys[0]) * (px - xs[2]) + (xs[0] - xs[2]) * (py - ys[2])) / d
        w2 = 1 - w0 - w1
        inside = (w0 >= 0) & (w1 >= 0) & (w2 >= 0)
        if not inside.any():
            continue
        z = w0 * zs[0] + w1 * zs[1] + w2 * zs[2]
        sub = zb[y0:y1 + 1, x0:x1 + 1]
        m = inside & (z < sub)
        sub[m] = z[m]
        img[y0:y1 + 1, x0:x1 + 1][m] = col
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(out)


def main():
    path, out = sys.argv[1], sys.argv[2]
    frames, names, geoms, atomics, col = read_dff(path)
    print("frames:", len(frames), names)
    print("geometrias:", len(geoms), "atomics:", atomics)
    assert col is not None and col[:4] == b"COL3", "colisao embutida ausente"
    print("colisao: %s, %d bytes" % (col[:4].decode(), len(col)))
    allt, allc = [], []
    wheel_atomic = None
    for fi, gi in atomics:
        nm = names[fi]
        g = geoms[gi]
        if nm == "chassis_vlo":
            continue
        if nm == "wheel":
            if wheel_atomic is not None:
                continue
            wheel_atomic = gi
            # o jogo clona a roda para as 4 posicoes
            for wn in ("wheel_rf_dummy", "wheel_lf_dummy", "wheel_rb_dummy", "wheel_lb_dummy"):
                pos = world_pos(frames, names.index(wn))
                allt.append(g["v"][g["tri"]] + pos)
                allc += [shade_color(g["mats"][m]) for m in g["mat"]]
            continue
        pos = world_pos(frames, fi)
        allt.append(g["v"][g["tri"]] + pos)
        allc += [shade_color(g["mats"][m]) for m in g["mat"]]
    tris = np.concatenate(allt)
    base = out.rsplit(".", 1)[0]
    views = {"34_frente": (math.radians(-150), math.radians(16)),
             "lado": (math.radians(-90), math.radians(3)),
             "34_traseira": (math.radians(-35), math.radians(20)),
             "frente": (math.radians(180), math.radians(8)),
             "traseira": (math.radians(0), math.radians(8))}
    for k, v in views.items():
        render(tris, allc, "%s_%s.png" % (base, k), v)
        print("salvo", "%s_%s.png" % (base, k))


def shade_color(rgba):
    rgb = tuple(rgba[:3])
    if rgb in PAINT:
        return PAINT[rgb]
    if rgb in LIGHTS:
        return (235, 240, 255)
    if rgb in TAILS:
        return (255, 90, 90)
    return rgb


if __name__ == "__main__":
    main()

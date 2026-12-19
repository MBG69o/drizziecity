#!/usr/bin/env python3
"""
Gera os dados do mapa de Canapi (AL) para o jogo a partir de fontes públicas:

  * Satélite Sentinel-2 L2A (ESA Copernicus, via AWS Open Data "sentinel-cogs"),
    composição mediana sem nuvens (ver tools/s2.py).
  * Relevo: Copernicus DEM GLO-30 (AWS Open Data).
  * Ruas, rios, povoados e pontos: OpenStreetMap (via Overpass API) - ODbL.
  * Construções: Google Open Buildings v3 (detectadas em imagens de satélite) - CC BY 4.0,
    complementadas pelos prédios do OSM.
  * Limite municipal: IBGE (via tbrugz/geodata-br).

Uso:
  python3 build_map.py <pasta_downloads> <pasta_saida>

A pasta de downloads precisa ter: s2.png, s2.png.json, dem.npy, osm.json, ob.csv, canapi.json
"""
import sys, os, json, csv, math, hashlib
import numpy as np
from PIL import Image
from pyproj import Transformer
from shapely.geometry import shape, Point, Polygon, LineString
from shapely import wkt
from shapely.ops import unary_union

csv.field_size_limit(10**8)
SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)

ORIGIN_LL = (-37.6012, -9.1174)  # centro de Canapi (lon, lat)
tr = Transformer.from_crs('EPSG:4326', 'EPSG:32724', always_xy=True)
E0, N0 = tr.transform(*ORIGIN_LL)

def to_local(lon, lat):
    e, n = tr.transform(lon, lat)
    return (e - E0, -(n - N0))  # x = leste, z = sul (convenção three.js)

grid = json.load(open(os.path.join(SRC, 's2.png.json')))
# extensão em coordenadas locais
gx0, gz0 = grid['xmin'] - E0, -(grid['ymax'] - N0)
gx1, gz1 = grid['xmax'] - E0, -(grid['ymin'] - N0)

# ---------------------------------------------------------------- limite municipal
mun = shape(json.load(open(os.path.join(SRC, 'canapi.json')))['geometry'])
mun_local = Polygon([to_local(*c) for c in mun.exterior.coords])
mun_zone = mun_local.buffer(1500)  # um pouco além da divisa
boundary = [round(v, 1) for c in mun_local.simplify(20).exterior.coords for v in c]

# ---------------------------------------------------------------- relevo
dem = np.load(os.path.join(SRC, 'dem.npy')).astype(np.float32)
# suavização leve (gaussiana separável) para remover ruído do DSM (árvores/casas)
def blur(a, s):
    r = int(s * 3)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum()
    a = np.apply_along_axis(lambda m: np.convolve(np.pad(m, r, mode='edge'), k, 'valid'), 0, a)
    a = np.apply_along_axis(lambda m: np.convolve(np.pad(m, r, mode='edge'), k, 'valid'), 1, a)
    return a
DEM_CELL = (gx1 - gx0) / dem.shape[1]
terrain_meta = None  # gravado depois de carregar as construções (o relevo é aplainado sob os povoados)

# ---------------------------------------------------------------- satélite
sat = Image.open(os.path.join(SRC, 's2.png')).convert('RGB')
arr = np.asarray(sat).astype(np.float32)
# realce de contraste suave e correção de cor (Sentinel TCI fica escuro)
lo, hi = np.percentile(arr, 1), np.percentile(arr, 99.5)
arr = np.clip((arr - lo) / (hi - lo), 0, 1) ** 0.85 * 255
sat = Image.fromarray(arr.astype(np.uint8))
sat.save(os.path.join(OUT, 'sat_hi.jpg'), quality=82, optimize=True)
sat.resize((sat.width // 2, sat.height // 2), Image.LANCZOS).save(os.path.join(OUT, 'sat_lo.jpg'), quality=80, optimize=True)

# ---------------------------------------------------------------- OSM
osm = json.load(open(os.path.join(SRC, 'osm.json')))['elements']

ROAD = {  # largura (m), superfície padrão, prioridade de desenho
    'trunk': (8.5, 'asphalt', 9), 'trunk_link': (6, 'asphalt', 9),
    'primary': (8.0, 'asphalt', 8), 'primary_link': (6, 'asphalt', 8),
    'secondary': (7.5, 'asphalt', 7), 'tertiary': (6.5, 'asphalt', 6), 'tertiary_link': (5, 'asphalt', 6),
    'residential': (6.5, 'paving_stones', 5), 'living_street': (5, 'paving_stones', 5),
    'unclassified': (5.0, 'dirt', 4), 'service': (4.0, 'dirt', 3), 'services': (5, 'asphalt', 3),
    'track': (3.6, 'dirt', 2), 'path': (1.6, 'dirt', 1), 'footway': (2, 'paving_stones', 1),
}
SURF = {'asphalt': 'asphalt', 'paved': 'paving_stones', 'concrete': 'asphalt', 'paving_stones': 'paving_stones',
        'sett': 'paving_stones', 'cobblestone': 'paving_stones', 'unpaved': 'dirt', 'dirt': 'dirt',
        'ground': 'dirt', 'gravel': 'gravel', 'sand': 'sand', 'compacted': 'gravel'}

town_pt = Point(0, 0)
node_index = {}
nodes = []
roads = []
for e in osm:
    t = e.get('tags', {})
    if e['type'] != 'way' or 'highway' not in t or t['highway'] not in ROAD:
        continue
    geom = e.get('geometry')
    if not geom or len(geom) < 2:
        continue
    pts = [to_local(g['lon'], g['lat']) for g in geom]
    if not any(mun_zone.contains(Point(p)) for p in pts[:: max(1, len(pts) // 6)] + [pts[-1]]):
        continue
    w, surf, prio = ROAD[t['highway']]
    s = t.get('surface')
    if s in SURF:
        surf = SURF[s]
    else:
        # ruas sem tag: no centro urbano normalmente são calçamento; zona rural terra
        mid = pts[len(pts) // 2]
        if t['highway'] == 'residential' and math.hypot(*mid) > 2500:
            surf = 'dirt'
    if t.get('ref', '').startswith('BR') or t.get('ref', '').startswith('AL'):
        surf = 'asphalt'
    idx = []
    for nid, p in zip(e['nodes'], pts):
        if nid not in node_index:
            node_index[nid] = len(nodes)
            nodes.append(p)
        idx.append(node_index[nid])
    lanes = 2 if w >= 5 else 1
    roads.append(dict(t=t['highway'], s=surf, w=w, k=prio, n=t.get('name', ''), ref=t.get('ref', ''),
                      ow=1 if t.get('oneway') == 'yes' else 0, i=idx, l=lanes))

flat_nodes = [round(v, 2) for p in nodes for v in p]

# ---------------------------------------------------------------- rios / água
rivers, water = [], []
for e in osm:
    t = e.get('tags', {})
    if e['type'] != 'way' or not e.get('geometry'):
        continue
    pts = [to_local(g['lon'], g['lat']) for g in e['geometry']]
    if 'waterway' in t:
        if any(mun_zone.contains(Point(p)) for p in pts[::5]):
            rivers.append(dict(n=t.get('name', ''), t=t['waterway'], p=[round(v, 1) for p in pts for v in p]))
    elif t.get('natural') == 'water' and len(pts) > 3:
        if any(mun_zone.contains(Point(p)) for p in pts):
            water.append(dict(n=t.get('name', ''), p=[round(v, 1) for p in pts for v in p]))

# ---------------------------------------------------------------- construções
bpolys = []
for e in osm:
    t = e.get('tags', {})
    if e['type'] == 'way' and 'building' in t and e.get('geometry'):
        pts = [to_local(g['lon'], g['lat']) for g in e['geometry']]
        if len(pts) >= 4:
            try:
                pg = Polygon(pts)
                if pg.is_valid and pg.area > 8:
                    bpolys.append((pg, t.get('amenity') or t.get('building'), t.get('name', ''), int(t.get('building:levels', 0) or 0), 'osm'))
            except Exception:
                pass
osm_union = unary_union([b[0] for b in bpolys]) if bpolys else None

with open(os.path.join(SRC, 'ob.csv')) as f:
    r = csv.reader(f); hdr = next(r)
    gi = hdr.index('geometry'); ai = hdr.index('area_in_meters')
    for row in r:
        lat, lon = float(row[0]), float(row[1])
        c = to_local(lon, lat)
        if not mun_zone.contains(Point(c)):
            continue
        g = wkt.loads(row[gi])
        if g.geom_type != 'Polygon':
            continue
        pg = Polygon([to_local(x, y) for x, y in g.exterior.coords])
        if pg.area < 10 or pg.area > 6000:
            continue
        if osm_union is not None and osm_union.intersects(pg.centroid):
            continue
        bpolys.append((pg, 'house', '', 0, 'gob'))

def hrand(*a):
    return int(hashlib.md5(('|'.join(map(str, a))).encode()).hexdigest()[:8], 16) / 0xffffffff

buildings = []
for pg, kind, name, lv, src in bpolys:
    pg = pg.simplify(0.4)
    if pg.is_empty or pg.geom_type != 'Polygon':
        continue
    # retângulo orientado mínimo quando for quase retangular (fica mais limpo)
    mrr = pg.minimum_rotated_rectangle
    if pg.area / max(mrr.area, 1e-6) > 0.85:
        pg = mrr
    coords = list(pg.exterior.coords)[:-1]
    if len(coords) > 14:
        coords = list(pg.simplify(1.0).exterior.coords)[:-1]
    if len(coords) < 3:
        continue
    cx, cz = pg.centroid.x, pg.centroid.y
    d = math.hypot(cx, cz)
    if lv <= 0:
        rnd = hrand(round(cx), round(cz))
        if pg.area > 900:
            lv = 1 if rnd < 0.7 else 2
        elif d < 600 and pg.area > 90:
            lv = 2 if rnd < 0.22 else 1
        else:
            lv = 2 if rnd < 0.04 else 1
    buildings.append(dict(p=[round(v, 2) for c in coords for v in c], lv=lv, k=kind or 'house', n=name))

# ---------------------------------------------------------------- relevo (continuação)
# O Copernicus DEM é um modelo de SUPERFÍCIE: telhados e árvores entram na altura, e cada vila
# vira um "morro" falso. Onde há casas, troca a altura por uma estimativa do chão: abertura
# morfológica (mínimo e depois máximo numa janela de ~330 m), misturada por uma máscara de densidade.
def shift_stack(a, r, fn):
    p = np.pad(a, r, mode='edge'); out = a.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            out = fn(out, p[r + dy:r + dy + a.shape[0], r + dx:r + dx + a.shape[1]])
    return out
cover = np.zeros_like(dem)
for b in buildings:
    xy = np.array(b['p']).reshape(-1, 2); cx, cz = xy.mean(0)
    i, j = int((cx - gx0) / DEM_CELL + 0.5), int((cz - gz0) / DEM_CELL + 0.5)
    if 0 <= j < cover.shape[0] and 0 <= i < cover.shape[1]:
        cover[j, i] += Polygon(xy).area
cover = blur(cover, 1.5) / (DEM_CELL * DEM_CELL)
wmask = blur(np.clip(cover * 10.0, 0, 1), 2.0)
wmask = np.clip(wmask * 1.6, 0, 1)
ground = shift_stack(shift_stack(dem, 5, np.minimum), 5, np.maximum)
ground = blur(ground, 1.5)
ground = np.clip(ground, dem - 6.0, dem)  # nunca levanta o terreno nem rebaixa mais de 6 m
drop = (dem - ground)[wmask > 0.5]
dem = dem * (1 - wmask) + ground * wmask
print('relevo: células aplainadas', int((wmask > 0.5).sum()), 'rebaixamento médio %.2f m, máx %.2f m' % (drop.mean() if drop.size else 0, drop.max() if drop.size else 0))
dem = blur(dem, 1.3)
hmin = float(np.floor(dem.min()))
h16 = np.clip((dem - hmin) * 50.0, 0, 65535).astype('<u2')  # resolução 2 cm
h16.tofile(os.path.join(OUT, 'terrain.bin'))
terrain_meta = dict(w=int(dem.shape[1]), h=int(dem.shape[0]), x0=gx0, z0=gz0, x1=gx1, z1=gz1,
                    cell=DEM_CELL, hmin=hmin, scale=1 / 50.0)

# ---------------------------------------------------------------- povoados
places, all_places = [], []
for e in osm:
    t = e.get('tags', {})
    if e['type'] == 'node' and 'place' in t and t.get('name'):
        p = to_local(e['lon'], e['lat']); all_places.append(dict(n=t['name'], t=t['place'], x=p[0], z=p[1]))
for e in osm:
    t = e.get('tags', {})
    if e['type'] == 'node' and 'place' in t and t.get('name'):
        p = to_local(e['lon'], e['lat'])
        if mun_local.buffer(400).contains(Point(p)):
            places.append(dict(n=t['name'], t=t['place'], x=round(p[0], 1), z=round(p[1], 1), src='osm'))

# Aglomerados de casas sem nome no OSM viram "sítios" (o nome pode ser corrigido em povoados.json)
cent = np.array([[Polygon(np.array(b['p']).reshape(-1, 2)).centroid.x, Polygon(np.array(b['p']).reshape(-1, 2)).centroid.y] for b in buildings])
cell = 350.0
keys = np.floor(cent / cell).astype(int)
from collections import Counter
cnt = Counter(map(tuple, keys))
clusters = []
for k, c in cnt.most_common():
    if c < 14:
        break
    cx, cz = (k[0] + 0.5) * cell, (k[1] + 0.5) * cell
    if not mun_local.contains(Point(cx, cz)):
        continue
    m = (np.abs(cent[:, 0] - cx) < cell * 1.5) & (np.abs(cent[:, 1] - cz) < cell * 1.5)
    mx, mz = cent[m].mean(0)
    if any(math.hypot(mx - p['x'], mz - p['z']) < (2600 if p['t'] == 'town' else 1100) for p in places + clusters):
        continue
    # povoado do OSM próximo (mesmo fora da divisa) empresta o nome
    near = min(all_places, key=lambda p: math.hypot(mx - p['x'], mz - p['z']), default=None)
    nm = near['n'] if near and math.hypot(mx - near['x'], mz - near['z']) < 1500 and near['t'] != 'town' else ''
    clusters.append(dict(n=nm, t='sitio' if not nm else near['t'], x=round(float(mx), 1), z=round(float(mz), 1), src='auto' if not nm else 'osm-near', houses=int(m.sum())))
clusters.sort(key=lambda c: (round(c['z'] / 3000), c['x']))
k = 0
for c in clusters:
    if not c['n']:
        k += 1; c['n'] = f'Sítio {k:02d}'
places += clusters

# arquivo editável com os nomes (o jogo usa o que estiver aqui)
pv_path = os.path.join(OUT, 'povoados.json')
if os.path.exists(pv_path):
    old = {(round(p['x']), round(p['z'])): p['n'] for p in json.load(open(pv_path))}
    for p in places:
        p['n'] = old.get((round(p['x']), round(p['z'])), p['n'])
json.dump(places, open(pv_path, 'w'), ensure_ascii=False, indent=1)

# ---------------------------------------------------------------- pontos de interesse
pois = []
for e in osm:
    t = e.get('tags', {})
    a = t.get('amenity') or t.get('shop') or t.get('leisure')
    if not a:
        continue
    if e['type'] == 'node':
        p = to_local(e['lon'], e['lat'])
    elif e.get('geometry'):
        g = e['geometry']; p = to_local(sum(x['lon'] for x in g) / len(g), sum(x['lat'] for x in g) / len(g))
    else:
        continue
    if mun_local.buffer(300).contains(Point(p)):
        pois.append(dict(k=a, n=t.get('name', ''), x=round(p[0], 1), z=round(p[1], 1)))

meta = dict(
    name='Canapi - AL', origin=dict(lon=ORIGIN_LL[0], lat=ORIGIN_LL[1], utm='EPSG:32724', e=E0, n=N0),
    terrain=terrain_meta, sat=dict(x0=gx0, z0=gz0, x1=gx1, z1=gz1),
    attribution=[
        'Imagem de satélite: Copernicus Sentinel-2 (ESA), dados 2025, processado',
        'Relevo: Copernicus DEM GLO-30 © DLR/Airbus, ESA',
        'Ruas, rios e povoados: © colaboradores do OpenStreetMap (ODbL)',
        'Construções: Google Open Buildings v3 (CC BY 4.0) e OpenStreetMap',
        'Limite municipal: IBGE',
    ])
data = dict(meta=meta, boundary=boundary, nodes=flat_nodes, roads=roads, rivers=rivers, water=water,
            buildings=buildings, pois=pois)
json.dump(data, open(os.path.join(OUT, 'map.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('roads', len(roads), 'nodes', len(nodes), 'buildings', len(buildings), 'places', len(places), 'pois', len(pois),
      'rivers', len(rivers), 'water', len(water))

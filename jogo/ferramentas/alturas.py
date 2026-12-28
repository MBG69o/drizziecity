"""Altura e presenca dos predios (Google Open Buildings 2.5D Temporal, 2023, CC BY 4.0), 2 m. Uso: python3 alturas.py, na pasta que tem osm/."""
import urllib.request,json,math,numpy as np,rasterio,concurrent.futures as cf,time,sys
from rasterio.enums import Resampling
from rasterio.warp import transform
m=json.load(urllib.request.urlopen('https://storage.googleapis.com/open-buildings-temporal-data/v1/manifests/07_EPSG_32724_2023_06_30.json')); T=lambda a,b:tuple(v[0] for v in transform("EPSG:4326","EPSG:32724",[a],[b]))
CX,CY=-37.6045,-9.1175;KX=111320*math.cos(math.radians(CY));KY=110600
q=[T(CX+x/KX,CY-z/KY) for x in(-11040,25020) for z in(-20640,20700)]; X0,X1=min(a[0] for a in q),max(a[0] for a in q);Y0,Y1=min(a[1] for a in q),max(a[1] for a in q); print(X0,X1,Y0,Y1)
S=[]
for t in m['tilesets']:
    for s in t['sources']:
        a=s['affineTransform'];d=s['dimensions'];x,y=a['translateX'],a['translateY']
        if x<X1 and x+d['width']/2>X0 and y>Y0 and y-d['height']/2<Y1: S.append((x,y,d['width'],d['height'],'https://storage.googleapis.com/open-buildings-temporal-data/v1/geotiffs/07'+s['uris'][0]))
from rasterio.warp import reproject,transform as tf
R=2;x0,z0=-11070,-20670;W=(25080+11070)//R;H=(20730+20670)//R
A=np.zeros((H,W),'u1');P=np.zeros((H,W),'u1')
def f(s):
    x,y,w,h,u=s
    lo,la=tf('EPSG:32724','EPSG:4326',[x,x+w/2,x,x+w/2],[y,y,y-h/2,y-h/2])
    c0=max(0,int(((min(lo)-CX)*KX-x0)/R)-2);c1=min(W,int(((max(lo)-CX)*KX-x0)/R)+3);r0=max(0,int(((CY-max(la))*KY-z0)/R)-2);r1=min(H,int(((CY-min(la))*KY-z0)/R)+3)
    if c1<=c0 or r1<=r0: return None
    tr=rasterio.Affine(R/KX,0,CX+(x0+c0*R)/KX,0,-R/KY,CY-(z0+r0*R)/KY); o=[]
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',GDAL_HTTP_MULTIRANGE='YES',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif',GDAL_HTTP_MAX_RETRY=4,GDAL_CACHEMAX=128):
        with rasterio.open(u) as r:
            for b,k in((2,10),(3,255)):
                a=r.read(b,out_shape=(h//4,w//4),resampling=Resampling.average); np.maximum(a,0,out=a); d=np.zeros((r1-r0,c1-c0),'f4')
                reproject(a,d,src_transform=r.transform*rasterio.Affine.scale(4),src_crs='EPSG:32724',dst_transform=tr,dst_crs='EPSG:4326',resampling=Resampling.bilinear); o.append(np.clip(d*k,0,255).astype('u1')); del a,d
    return r0,r1,c0,c1,o
with cf.ThreadPoolExecutor(4) as e:
    for q in e.map(f,S):
        if q: r0,r1,c0,c1,o=q; np.maximum(A[r0:r1,c0:c1],o[0],out=A[r0:r1,c0:c1]); np.maximum(P[r0:r1,c0:c1],o[1],out=P[r0:r1,c0:c1]); print(r0,c0,time.process_time(),flush=True)
np.savez_compressed('osm/alt.npz',A=A,P=P); print(P.shape,float((P>85).mean()),np.percentile(A[P>128],[10,50,90,98]))

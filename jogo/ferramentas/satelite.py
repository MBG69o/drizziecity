"""Cor do chão, água e mata por satélite (Copernicus Sentinel-2, julho, novembro e dezembro de 2026). Uso: python3 satelite.py, na pasta que tem osm/."""
import rasterio,numpy as np,math,concurrent.futures as cf,sys
from rasterio.vrt import WarpedVRT
from rasterio.windows import Window
from rasterio.transform import from_origin
CX,CY=-37.6045,-9.1175; KX=111320*math.cos(math.radians(CY)); KY=110600; R=10
X0,Z0,X1,Z1=-11070,-20670,25080,20730; W=int((X1-X0)/R);H=int((Z1-Z0)/R)
tr=rasterio.Affine(R/KX,0,CX+X0/KX,0,-R/KY,CY-Z0/KY)
def ler(a):
    T,d,s,b=a; y,m=d[:4],int(d[4:6]); u=f'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/24/L/{T}/{y}/{m}/{s}_24L{T}_{d}_0_L2A/{b}.tif'
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',GDAL_HTTP_MULTIRANGE='YES',GDAL_HTTP_MERGE_CONSECUTIVE_RANGES='YES',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif'):
        with rasterio.open(u) as f, WarpedVRT(f,crs='EPSG:4326',transform=tr,width=W,height=H,resampling=rasterio.enums.Resampling.bilinear,src_nodata=0,nodata=0) as v: return a,v.read(1)
def dezembro(r):
    """Mediana das passagens limpas de 15, 17 e 25 de dezembro; onde houve nuvem, 27 e 30 de novembro."""
    D=['C20261215','A20261217','C20261225','B20261130','A20261127']; o={}
    def f(a):
        d,T,b=a; u=f'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/24/L/{T}/2026/{int(d[5:7])}/S2{d[0]}_24L{T}_{d[1:]}_0_L2A/{b}.tif'
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif',GDAL_HTTP_MAX_RETRY=4):
            with rasterio.open(u) as s, WarpedVRT(s,crs='EPSG:4326',transform=tr,width=W,height=H,resampling=rasterio.enums.Resampling.nearest if b=='SCL' else rasterio.enums.Resampling.cubic,src_nodata=0,nodata=0) as v: return a,v.read(1)
    with cf.ThreadPoolExecutor(12) as e:
        for (d,T,b),a in e.map(f,[(d,T,b) for d in D for T in('XQ','XR') for b in('B02','B03','B04','B08','B11','SCL')]): o[d,b]=np.maximum(o.get((d,b),0),a)
    ok=np.stack([np.isin(o[d,'SCL'],(4,5,6,7,11)) for d in D])
    for b in('B02','B03','B04','B08','B11'):
        a=np.stack([o[d,b] for d in D]).astype('f4'); a[~ok]=np.nan; m=np.nan_to_num(np.nanmedian(a[:3],0),nan=-1); n=np.nan_to_num(np.nanmedian(a[3:],0),nan=0); r['12'+b]=np.where(m<0,n,m).astype('u2')
S=[('20260713','S2B'),('20261107','S2A')]
J=[(T,d,s,b) for d,s in S for T in('XQ','XR') for b in('B02','B03','B04','B08','B11')]
o={}
with cf.ThreadPoolExecutor(10) as e:
    for (T,d,s,b),a in e.map(ler,J):
        k=d[4:6]+b; o[k]=np.maximum(o.get(k,0),a) if k in o else a
dezembro(o); np.savez_compressed("osm/sat.npz",**o); print(W,H,{k:(int(v.min()),np.percentile(v,[2,50,98]).tolist(),float((v==0).mean())) for k,v in o.items()})

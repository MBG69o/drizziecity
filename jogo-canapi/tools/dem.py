import os,json,sys,numpy as np,rasterio
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_origin
os.environ.setdefault('CURL_CA_BUNDLE','/root/.ccr/ca-bundle.crt')
os.environ['GDAL_DISABLE_READDIR_ON_OPEN']='EMPTY_DIR'
g=json.load(open(sys.argv[1]))
res=float(sys.argv[3]) if len(sys.argv)>3 else 30.0
w=int((g['xmax']-g['xmin'])/res); h=int((g['ymax']-g['ymin'])/res)
dst=np.full((h,w),np.nan,np.float32)
tr=from_origin(g['xmin'],g['ymax'],res,res)
for lat in ['S10','S09']:
  for lon in ['W038']:
    n=f'Copernicus_DSM_COG_10_{lat}_00_{lon}_00_DEM'
    url=f'/vsicurl/https://copernicus-dem-30m.s3.eu-central-1.amazonaws.com/{n}/{n}.tif'
    with rasterio.open(url) as ds:
      tmp=np.full((h,w),np.nan,np.float32)
      reproject(ds.read(1),tmp,src_transform=ds.transform,src_crs=ds.crs,dst_transform=tr,dst_crs=g['crs'],resampling=Resampling.bilinear,dst_nodata=np.nan)
      dst=np.where(np.isnan(dst),tmp,dst)
print(w,h,np.nanmin(dst),np.nanmax(dst),np.isnan(dst).sum())
np.save(sys.argv[2],dst)

import os, json, sys, subprocess, numpy as np, rasterio
from rasterio.windows import from_bounds
from rasterio.warp import transform_bounds
from rasterio.enums import Resampling
from PIL import Image
os.environ.setdefault('CURL_CA_BUNDLE','/root/.ccr/ca-bundle.crt')
os.environ['GDAL_DISABLE_READDIR_ON_OPEN']='EMPTY_DIR'
OUT=sys.argv[1]
W,S,E,N=-37.705,-9.305,-37.385,-8.948
xmin,ymin,xmax,ymax=transform_bounds('EPSG:4326','EPSG:32724',W,S,E,N)
xmin=np.floor(xmin/10)*10; ymin=np.floor(ymin/10)*10; xmax=np.ceil(xmax/10)*10; ymax=np.ceil(ymax/10)*10
w=int((xmax-xmin)/10); h=int((ymax-ymin)/10)
print('grid',xmin,ymin,xmax,ymax,w,h)
B='https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/24/L'
scenes=sys.argv[2:]
stack=[]
for sc in scenes:
    t=sc[7:9] if False else sc.split('_')[1][3:]
    date=sc.split('_')[2]; ym=f"{date[:4]}/{int(date[4:6])}"
    base=f"/vsicurl/{B}/{t}/{ym}/{sc}"
    img=np.zeros((3,h,w),np.float32); m=np.zeros((h,w),bool)
    try:
      with rasterio.open(base+'/TCI.tif') as ds:
        win=from_bounds(xmin,ymin,xmax,ymax,ds.transform)
        a=ds.read(window=win,boundless=True,fill_value=0,out_shape=(3,h,w)).astype(np.float32)
      with rasterio.open(base+'/SCL.tif') as ds:
        win=from_bounds(xmin,ymin,xmax,ymax,ds.transform)
        scl=ds.read(1,window=win,boundless=True,fill_value=0,out_shape=(h,w),resampling=Resampling.nearest)
    except Exception as e:
        print('fail',sc,e); continue
    bad=np.isin(scl,[0,1,3,8,9,10,11])|(a.sum(0)==0)
    a[:,bad]=np.nan
    print(sc,'valid%',round(100*(1-bad.mean()),1),flush=True)
    stack.append(a)
st=np.stack(stack)
med=np.nanmedian(st,axis=0)
med=np.nan_to_num(med,nan=128)
Image.fromarray(np.clip(med.transpose(1,2,0),0,255).astype(np.uint8)).save(OUT)
json.dump({'crs':'EPSG:32724','xmin':xmin,'ymin':ymin,'xmax':xmax,'ymax':ymax,'w':w,'h':h,'scenes':scenes},open(OUT+'.json','w'))

import os,sys,re,io,json,time,urllib.request,concurrent.futures as cf
import pyarrow.parquet as pq, shapely, shapely.geometry as sg
H='https://overturemaps-us-west-2.s3.amazonaws.com/'; REL='release/2026-12-16.0/'
X0,Y0,X1,Y1=-37.85,-9.35,-37.37,-8.90
TH=dict(segment='transportation',place='places',division='divisions',division_area='divisions',infrastructure='base',land_use='base',water='base',building='buildings',address='addresses',land='base',land_cover='base',connector='transportation',building_part='buildings')
def get(u,h={}):
    for i in range(5):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers=h),timeout=60).read()
        except Exception as e:
            err=e; time.sleep(1.5*(i+1))
    raise err
class F(io.RawIOBase):
    def __init__(s,k,n): s.k,s.n,s.p=k,n,0; s.t0=max(0,n-(1<<20)); s.tail=get(H+k,{'Range':f'bytes={s.t0}-{n-1}'})
    def readable(s):return True
    def seekable(s):return True
    def seek(s,o,w=0): s.p=o if w==0 else s.p+o if w==1 else s.n+o; return s.p
    def tell(s):return s.p
    def read(s,n=-1):
        if n<0:n=s.n-s.p
        if n==0:return b''
        a=s.p;b=min(s.n,a+n); s.p=b
        if a>=s.t0:return s.tail[a-s.t0:b-s.t0]
        return get(H+s.k,{'Range':f'bytes={a}-{b-1}'})
def one(a):
    k,n=a; f=pq.ParquetFile(F(k,n),pre_buffer=False); md=f.metadata; out=[]
    names=[md.schema.column(i).path for i in range(md.num_columns)]
    ix={c:names.index('bbox.'+c) for c in('xmin','xmax','ymin','ymax')}
    for g in range(md.num_row_groups):
        rg=md.row_group(g); s={c:rg.column(i).statistics for c,i in ix.items()}
        if s['xmin'].min>X1 or s['xmax'].max<X0 or s['ymin'].min>Y1 or s['ymax'].max<Y0: continue
        bb=f.read_row_group(g,columns=['bbox']).column('bbox').to_pylist()
        idx=[i for i,b in enumerate(bb) if b['xmin']<=X1 and b['xmax']>=X0 and b['ymin']<=Y1 and b['ymax']>=Y0]
        if not idx: continue
        t=f.read_row_group(g).take(idx)
        for r in t.to_pylist():
            r['geometry']=sg.mapping(shapely.from_wkb(r['geometry'])); r.pop('bbox',None); out.append(r)
    return out
os.makedirs("osm",exist_ok=True)
t=sys.argv[1]; ks=[];tok=''
while 1:
    x=get(H+f'?list-type=2&prefix={REL}theme={TH[t]}/type={t}/'+(f'&continuation-token={urllib.request.quote(tok,safe="")}' if tok else '')).decode()
    ks+=[(a,int(b)) for a,b in re.findall(r'<Key>([^<]*)</Key>.*?<Size>(\d+)',x)]
    m=re.search('<NextContinuationToken>([^<]*)',x)
    if not m:break
    tok=m[1]
print(t,len(ks),'files',flush=True); res=[]
with cf.ThreadPoolExecutor(8) as ex:
    for r in ex.map(one,ks): res+=r
json.dump(res,open(f'osm/{t}.json','w'),default=str); print(t,len(res),'rows',flush=True)

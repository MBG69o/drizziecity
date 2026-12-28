"""Gera data/world.bin a partir de dados reais: relevo (AWS Terrain Tiles),
rodovias/rios/cidades (Natural Earth) e divisas (IBGE). Uso: build_world.py <dir_downloads> <dir_saida>"""
import sys, json, math, struct, gzip, warnings, collections
import numpy as np, shapefile, networkx as nx
from PIL import Image, ImageDraw
from scipy import ndimage as ndi, sparse
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
from shapely.geometry import shape, Point, LineString
from shapely.ops import unary_union
from shapely.prepared import prep
warnings.filterwarnings('ignore')
D, OUT = sys.argv[1], sys.argv[2]
SCALE=20.0; LON0,LAT0=-54.0,-14.3; KX=111320*math.cos(math.radians(14.3))/SCALE; KZ=110570/SCALE
HALF=112000.0; N=3072; CELL=2*HALF/N; VS=0.12; STEP=16.0
rng=np.random.default_rng(7)
def P(lon,lat): return ((np.asarray(lon)-LON0)*KX, -(np.asarray(lat)-LAT0)*KZ)
# ---------- relevo
X0,X1,Y0,Y1=38,52,61,76
mos=np.zeros(((Y1-Y0+1)*256,(X1-X0+1)*256),np.float32)
for x in range(X0,X1+1):
    for y in range(Y0,Y1+1):
        a=np.asarray(Image.open(f'{D}/dem/{x}_{y}.png').convert('RGB')).astype(np.float32)
        mos[(y-Y0)*256:(y-Y0+1)*256,(x-X0)*256:(x-X0+1)*256]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
c=-HALF+(np.arange(N)+.5)*CELL
gx,gz=np.meshgrid(c,c); lon=LON0+gx/KX; lat=LAT0-gz/KZ
px=(lon+180)/360*128*256-X0*256; ms=np.radians(lat); py=(1-np.log(np.tan(ms)+1/np.cos(ms))/math.pi)/2*128*256-Y0*256
raw=ndi.map_coordinates(ndi.gaussian_filter(mos,.6),[py-.5,px-.5],order=1,mode='nearest')
def raster(geoms,n=N):
    s=n/(2*HALF); im=Image.new('L',(n,n)); d=ImageDraw.Draw(im)
    for g in geoms:
        for p in (g.geoms if g.geom_type=='MultiPolygon' else [g]):
            x,z=P(*np.array(p.exterior.coords)[:,:2].T); d.polygon(list(zip((x+HALF)*s,(z+HALF)*s)),fill=1)
            for i in p.interiors:
                x,z=P(*np.array(i.coords)[:,:2].T); d.polygon(list(zip((x+HALF)*s,(z+HALF)*s)),fill=0)
    return np.asarray(im).copy()
uf=json.load(open(f'{D}/uf.json'))
UFC={11:'RO',12:'AC',13:'AM',14:'RR',15:'PA',16:'AP',17:'TO',21:'MA',22:'PI',23:'CE',24:'RN',25:'PB',26:'PE',27:'AL',28:'SE',29:'BA',31:'MG',32:'ES',33:'RJ',35:'SP',41:'PR',42:'SC',43:'RS',50:'MS',51:'MT',52:'GO',53:'DF'}
UFS=[(UFC[int(f['properties']['codarea'])],shape(f['geometry']).buffer(0)) for f in uf['features']]
BR=unary_union([g for _,g in UFS]).buffer(0.02)
land=[shape(s.__geo_interface__) for s in shapefile.Reader(f'{D}/ne/ne_10m_land.shp').iterShapes(bbox=(-76,-36,-32,8))]
lakes=[shape(s.__geo_interface__) for s in shapefile.Reader(f'{D}/ne/ne_10m_lakes.shp').iterShapes(bbox=(-56,-34,-32,-28))]
lm=(raster(land)|raster([BR]))
low=[l for l in lakes if l.area>.05]
lm=lm&(1-raster(low)) if low else lm
dsea=ndi.distance_transform_edt(lm==0)*CELL; dland=ndi.distance_transform_edt(lm)*CELL
H=np.where(lm>0, np.maximum(raw,0)*VS*np.clip(dland/500,0,1)+np.clip(dland/60,0,1)*3.0, -np.minimum(3+dsea*.03,60)).astype(np.float32)
def samp(A,x,z,o=1):
    r=ndi.map_coordinates(A,[(np.atleast_1d(z)+HALF)/CELL-.5,(np.atleast_1d(x)+HALF)/CELL-.5],order=o,mode='nearest')
    return float(r[0]) if np.ndim(x)==0 else r
# ---------- biomas (0 amazonia 1 cerrado 2 caatinga 3 mata atlantica 4 pampa 5 pantanal)
B={0:[[(-75,7),(-49,7),(-44.2,-1),(-44.5,-5),(-48,-6.5),(-50,-11),(-54,-13.5),(-59.5,-15.8),(-62,-20),(-75,-20)]],
2:[[(-41.6,-2.7),(-36.5,-4.7),(-35.4,-5),(-35.6,-8.8),(-37.4,-10.6),(-39,-12.5),(-41,-14.8),(-43.8,-15.6),(-44,-12),(-43.2,-9.5),(-41.8,-6.5)]],
3:[[(-35.6,-4.9),(-34,-5),(-34,-11),(-38,-20),(-40,-25),(-48,-30.4),(-50.5,-30),(-53.5,-29.4),(-56,-28.6),(-55,-24),(-54.5,-22.5),(-51.5,-21.5),(-48,-21.7),(-46,-20.8),(-43.8,-19.6),(-42.3,-17),(-40.8,-15),(-38.8,-12.5),(-37.2,-10.6),(-35.4,-8.8)]],
4:[[(-50.5,-30.2),(-53.5,-29.6),(-56,-28.8),(-60,-30),(-58,-35),(-49,-35)]],
5:[[(-58.5,-16.3),(-56,-16.2),(-55,-18),(-55.6,-20.5),(-57.4,-21.6),(-59.5,-20),(-59,-17)]]}
bi=np.ones((512,512),np.uint8)
for k in (0,2,3,4,5):
    s=512/(2*HALF); im=Image.fromarray(bi); d=ImageDraw.Draw(im)
    for poly in B[k]:
        a=np.array(poly); x,z=P(a[:,0],a[:,1]); d.polygon(list(zip((x+HALF)*s,(z+HALF)*s)),fill=k)
    bi=np.asarray(im).copy()
# ---------- grafo rodoviario
T=[]; pb=prep(BR)
for sr in shapefile.Reader(f'{D}/ne/ne_10m_roads.shp',encoding='utf8').iterShapeRecords(bbox=(-74,-34,-34,5.4)):
    g=shape(sr.shape.__geo_interface__)
    if not pb.intersects(g): continue
    g=g.intersection(BR); r=sr.record.as_dict()
    for p in (g.geoms if hasattr(g,'geoms') else [g]):
        if p.geom_type=='LineString' and p.length>.01:
            xy=np.column_stack(P(*np.array(p.coords)[:,:2].T)); T.append((xy,1 if 'Major' in r['type'] else 0,r['scalerank']))
ends=np.array([e for t in T for e in (t[0][0],t[0][-1])])
# nos: junta extremidades proximas
SN=170.0
def cluster(pts,tol):
    par=list(range(len(pts)))
    def f(i):
        while par[i]!=i: par[i]=par[par[i]]; i=par[i]
        return i
    for a,b in cKDTree(pts).query_pairs(tol): par[f(a)]=f(b)
    return [f(i) for i in range(len(pts))]
# divide linhas onde uma extremidade encosta no meio de outra
segs=[]; tree=cKDTree(ends)
lines=[LineString(t[0]) for t in T]
for li,(xy,mj,rk) in enumerate(T):
    L=lines[li]; cand={i for i in tree.query_ball_point(xy.mean(0),L.length+SN)}
    cuts=[0,L.length]
    for i in cand:
        p=Point(ends[i])
        if L.distance(p)<SN:
            s=L.project(p)
            if min(abs(s-c0) for c0 in cuts)>SN*1.5: cuts.append(s)
    # cidades cortam depois
    cuts.sort(); ds=np.r_[0,np.cumsum(np.hypot(*np.diff(xy,axis=0).T))]
    for a,b in zip(cuts[:-1],cuts[1:]):
        k=(ds>a+1)&(ds<b-1); pts=np.vstack([[np.interp(a,ds,xy[:,0]),np.interp(a,ds,xy[:,1])],xy[k],[np.interp(b,ds,xy[:,0]),np.interp(b,ds,xy[:,1])]])
        segs.append([pts,mj,rk])
# ---------- cidades
FIX={'Xapeco':'Chapecó','Lajes':'Lages','Campo Murao':'Campo Mourão','Guajara-Miram':'Guajará-Mirim','Itanhaem':'Itanhaém','Açu':'Assu','Campos':'Campos dos Goytacazes','Guaira':'Guaíra','Juina':'Juína','Grajau':'Grajaú','Crato':'Crato'}
SKIP={'Jaboatao','Santissima Trindade','Porto Santana','Timon','Várzea Grande','Olinda','Santo André','Niterói','Duque de Caxias','Nova Iguaçu','Vila Velha','São José dos Pinhais','Canoas'}
CAP={'Brasília','São Paulo','Rio de Janeiro','Belo Horizonte','Vitória','Curitiba','Florianópolis','Porto Alegre','Campo Grande','Cuiabá','Goiânia','Palmas','Manaus','Belém','Macapá','Boa Vista','Porto Velho','Rio Branco','São Luís','Teresina','Fortaleza','Natal','João Pessoa','Recife','Maceió','Aracaju','Salvador'}
CAPUF={'Palmas':'TO','Vitória':'ES','Boa Vista':'RR','Campo Grande':'MS'}
cs=[]
for r in shapefile.Reader(f'{D}/ne/ne_10m_populated_places.shp').iterRecords():
    r=r.as_dict()
    if r['ADM0_A3']!='BRA' or r['NAME'] in SKIP: continue
    p=Point(r['LONGITUDE'],r['LATITUDE']); u=min(UFS,key=lambda t:t[1].distance(p))[0]; nm=FIX.get(r['NAME'],r['NAME'])
    cap=nm in CAP and CAPUF.get(nm,u)==u; x,z=P(p.x,p.y); cs.append([nm,u,max(r['POP_MAX'],r['POP_OTHER'] or 0),cap,float(x),float(z)])
POPFIX={'Sinop':196000,'Palmas':313000,'Santos':430000,'Anápolis':398000,'Taubaté':310000,'Limeira':291000}
FORCE={'Santos','Paranaguá','Itabuna','Sinop','Anápolis','Jaguarão','Taubaté','Campinas','Itajaí','Russas'}
for c0 in cs:
    if c0[0] in POPFIX and not c0[3] and not (c0[0]=='Palmas' and c0[1]!='TO'): c0[2]=POPFIX[c0[0]]
cs.sort(key=lambda c:(-c[3],c[0] not in FORCE,-c[2]))
rad=lambda pop:float(np.clip(130+95*math.log10(max(pop,2e4)/2e4)**1.5*2.2,150,900))
cities=[]; allp=np.vstack([s[0] for s in segs])
for c0 in cs:
    R=rad(c0[2])
    if len(cities)>=230: break
    if any(a[0]==c0[0] and a[1]==c0[1] for a in cities): continue
    if any(math.hypot(a[4]-c0[4],a[5]-c0[5])<R+a[6]+(350 if c0[0] in FORCE else 1500) for a in cities): continue
    # ponto mais proximo na malha
    best=min(((LineString(s[0]).distance(Point(c0[4],c0[5])),i) for i,s in enumerate(segs)))
    if best[0]>(3600 if c0[0] in FORCE else 2200): 
        if c0[3]: print('capital sem estrada',c0,best)
        continue
    pts,mj,rk=segs[best[1]]; L=LineString(pts); s=L.project(Point(c0[4],c0[5])); q=L.interpolate(s)
    if any(math.hypot(a[4]-q.x,a[5]-q.y)<R+a[6]+(300 if c0[0] in FORCE else 1400) for a in cities): continue
    if s<400: q=Point(pts[0])
    elif s>L.length-400: q=Point(pts[-1])
    else:
        ds=np.r_[0,np.cumsum(np.hypot(*np.diff(pts,axis=0).T))]; k=ds<s
        segs[best[1]]=[np.vstack([pts[k],[q.x,q.y]]),mj,rk]; segs.append([np.vstack([[q.x,q.y],pts[~k]]),mj,rk])
    cities.append([c0[0],c0[1],c0[2],c0[3],q.x,q.y,R])
print('cidades',len(cities),'faltam capitais',CAP-{c0[0] for c0 in cities if c0[3]})
E_=np.array([e for s in segs for e in (s[0][0],s[0][-1])]); lab=cluster(E_,SN)
pos={}
for i,l in enumerate(lab): pos.setdefault(l,[]).append(E_[i])
pos={k:np.mean(v,0) for k,v in pos.items()}
ctree=cKDTree(np.array(list(pos.values()))); keys=list(pos)
for c0 in cities:
    d,i=ctree.query([c0[4],c0[5]]); c0.append(keys[i]); c0[4],c0[5]=pos[keys[i]]
G=nx.MultiGraph()
for i,s in enumerate(segs):
    a,b=lab[2*i],lab[2*i+1]
    if a==b: continue
    p=s[0].copy(); p[0]=pos[a]; p[-1]=pos[b]; ln=np.hypot(*np.diff(p,axis=0).T).sum()
    if any(abs(d['len']-ln)<ln*.15 for d in (G.get_edge_data(a,b) or {}).values()): continue
    G.add_edge(a,b,pts=p,a=a,mj=s[1],rk=s[2],len=ln)
cn={c0[7] for c0 in cities}
# une componentes proximas
comps=sorted(nx.connected_components(G),key=len,reverse=True); main=set(comps[0])
for cc in comps[1:]:
    m=np.array([pos[k] for k in main]); mk=list(main); o=list(cc); d,i=cKDTree(m).query(np.array([pos[k] for k in o])); j=int(d.argmin())
    if d[j]<2500: G.add_edge(o[j],mk[i[j]],pts=np.array([pos[o[j]],pos[mk[i[j]]]]),a=o[j],mj=0,rk=5,len=float(d[j])); main|=cc
for cc in list(nx.connected_components(G)):
    if not (cc&cn): G.remove_nodes_from(cc)
# poda pontas curtas e funde grau 2
ch=True
while ch:
    ch=False
    for n in list(G.nodes):
        if n in cn or n not in G: continue
        if G.degree(n)==1:
            _,m,k,d=next(iter(G.edges(n,keys=True,data=True)))
            if d['len']<900: G.remove_node(n); ch=True; continue
        if G.degree(n)==2:
            es=list(G.edges(n,keys=True,data=True)); 
            if len(es)!=2 or es[0][1]==n or es[1][1]==n or es[0][1]==es[1][1]: continue
            (_,a,ka,da),(_,b,kb,db)=es
            pa=da['pts'] if da['a']==a else da['pts'][::-1]; pb_=db['pts'] if db['a']==n else db['pts'][::-1]
            G.remove_node(n); G.add_edge(a,b,pts=np.vstack([pa,pb_[1:]]),a=a,mj=int(da['mj'] and db['mj']) if min(da['len'],db['len'])>800 else int(da['mj'] or db['mj']),rk=min(da['rk'],db['rk']),len=da['len']+db['len']); ch=True
print('nos',G.number_of_nodes(),'arestas',G.number_of_edges(),'comp',[len(c0) for c0 in nx.connected_components(G)],'km',sum(d['len'] for *_,d in G.edges(data=True))/1000)
print('fora da malha',[c0[:4] for c0 in cities if c0[7] not in G]); cities=[c0 for c0 in cities if c0[7] in G]
nodes=list(G.nodes); nid={n:i for i,n in enumerate(nodes)}; NP=np.array([pos[n] for n in nodes])
edges=[dict(a=nid[d['a']],b=nid[v if d['a']==u else u],pts=d['pts'],mj=d['mj'],rk=d['rk']) for u,v,d in G.edges(data=True)]
# ---------- strokes (continuidade nos cruzamentos) e suavizacao
def resample(p,step):
    ds=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; k=ds.searchsorted(ds[-1]); n=max(2,int(round(ds[-1]/step))+1); s=np.linspace(0,ds[-1],n)
    return np.column_stack([np.interp(s,ds,p[:,i]) for i in range(p.shape[1])])
for e in edges: e['r']=resample(e['pts'],STEP)
inc=collections.defaultdict(list)
for i,e in enumerate(edges): inc[e['a']].append((i,0)); inc[e['b']].append((i,1))
def dirv(i,end):
    r=edges[i]['r'] if end==0 else edges[i]['r'][::-1]; v=r[min(len(r)-1,20)]-r[0]; return v/(np.linalg.norm(v)+1e-9)
pair={}
for n,l in inc.items():
    c0=sorted((float(dirv(*a)@dirv(*b)),a,b) for x,a in enumerate(l) for b in l[x+1:] if a[0]!=b[0])
    us=set()
    for dt,a,b in c0:
        if dt>-.35: break
        if a in us or b in us: continue
        us|={a,b}; pair[a]=b; pair[b]=a
SG=95/STEP; PAD=int(4*SG)
def ext(i,end):
    """pontos alem da extremidade, seguindo o par"""
    out=[]; cur=(i,end)
    while len(out)<PAD:
        nx_=pair.get(cur)
        if nx_ is None: break
        r=edges[nx_[0]]['r'] if nx_[1]==0 else edges[nx_[0]]['r'][::-1]; out+=list(r[1:]); cur=(nx_[0],1-nx_[1])
        if len(out)>PAD*3: break
    if len(out)<PAD:
        r=edges[i]['r'] if end==0 else edges[i]['r'][::-1]; q=[r[0]] if not out else out; base=q[-1]; 
        prev=q[-2] if len(q)>1 else r[1]; v=base-prev
        out+= [base+v*(k+1) for k in range(PAD-len(out))]
    return np.array(out[:PAD])
sm=[]
for i,e in enumerate(edges):
    a=ext(i,0)[::-1]; b=ext(i,1); q=np.vstack([a,e['r'],b]); q=ndi.gaussian_filter1d(q,SG,axis=0); sm.append(q[PAD:-PAD])
newp={}
for n,l in inc.items():
    pr=[x for x in l if x in pair]; use=pr or l
    newp[n]=np.mean([sm[i][0 if en==0 else -1] for i,en in use],0)
for i,e in enumerate(edges):
    s=sm[i]; n=len(s); w=np.clip(1-np.arange(n)/16,0,1); w=w*w*(3-2*w)
    if n<33: w=np.linspace(1,0,n)
    s=s+(newp[e['a']]-s[0])*w[:,None]; s=s+(newp[e['b']]-s[-1])*w[::-1][:,None]; e['p']=resample(s,STEP)
NP=np.array([newp[n] for n in range(len(nodes))])
for c0 in cities: c0[7]=nid[c0[7]]; c0[4],c0[5]=NP[c0[7]]
# ---------- nivelamento de cidades
Hs=ndi.gaussian_filter(H,2.0)
BELT=460
for c0 in cities:
    h=max(float(samp(Hs,c0[4],c0[5])),4.0); c0.append(h); R=c0[6]+BELT*.55
    i0=int((c0[4]+HALF)/CELL); j0=int((c0[5]+HALF)/CELL); k=int((R+700)/CELL)+1; sl=(slice(max(0,j0-k),j0+k),slice(max(0,i0-k),i0+k))
    d=np.hypot(gx[sl]-c0[4],gz[sl]-c0[5]); t=np.clip((d-R)/600,0,1); t=t*t*(3-2*t)
    m=(H[sl]>0)|(d<c0[6]*.7); H[sl]=np.where(m,h+(H[sl]-h)*t,H[sl])
Hs=ndi.gaussian_filter(H,1.5)
# ---------- rios
riv=[]
for sr in shapefile.Reader(f'{D}/ne/ne_10m_rivers_lake_centerlines.shp',encoding='utf8').iterShapeRecords(bbox=(-74,-34,-34,5.4)):
    g=shape(sr.shape.__geo_interface__); r=sr.record.as_dict()
    if not pb.intersects(g) or r['scalerank']>7: continue
    for p in (g.geoms if g.geom_type=='MultiLineString' else [g]):
        q=np.column_stack(P(*np.array(p.coords)[:,:2].T))
        if np.hypot(*np.diff(q,axis=0).T).sum()<400: continue
        q=resample(q,32); q=ndi.gaussian_filter1d(q,3,axis=0,mode='nearest'); q=resample(q,32); w={0:75,1:75,2:60,3:45,4:36,5:28,6:22,7:16}[max(0,r['scalerank'])]
        if (r['name'] or '') in('Amazonas','Solimões','Amazon'): w=110
        for _r in range(3):   # o rio contorna a cidade em vez de alaga-la
            for c0 in cities:
                v=q-np.array(c0[4:6]); d=np.hypot(*v.T); R_=c0[6]+w+60; k=d<R_
                if k.any(): q[k]=np.array(c0[4:6])+v[k]/np.maximum(d[k],1)[:,None]*R_
            q=resample(q,32)
        lv=ndi.minimum_filter1d(samp(Hs,q[:,0],q[:,1]),9)-5.5; lv=ndi.gaussian_filter1d(lv,8,mode='nearest'); lv=np.maximum(lv,-.4)
        riv.append(dict(n=r['name'] or '',w=w,p=q,h=lv))
print('rios',len(riv),sum(len(r['p']) for r in riv))
# ---------- greide
off=np.cumsum([0]+[len(e['p']) for e in edges]); M=off[-1]; NN=len(nodes)
PT=np.vstack([e['p'] for e in edges]); I=[];J=[];W=[]
gid=np.arange(M)+NN
for i,e in enumerate(edges): gid[off[i]]=e['a']; gid[off[i+1]-1]=e['b']
for i,e in enumerate(edges):
    g=gid[off[i]:off[i+1]]; I+=list(g[:-1]);J+=list(g[1:]);W+=list(np.maximum(np.hypot(*np.diff(e['p'],axis=0).T),.5))
XY=np.zeros((NN+M,2)); XY[:NN]=NP; XY[NN:]=PT; I=np.array(I);J=np.array(J);W=np.array(W)
h0=np.maximum(samp(Hs,XY[:,0],XY[:,1]),3.2); fixed=np.zeros(NN+M,bool); fv=np.zeros(NN+M)
used=np.zeros(NN+M,bool); used[gid]=True
Wm=sparse.csr_matrix((np.r_[W,W],(np.r_[I,J],np.r_[J,I])),shape=(NN+M,NN+M))
for c0 in cities:
    d=np.hypot(XY[:,0]-c0[4],XY[:,1]-c0[5]); k=d<c0[6]+BELT; fixed|=k; fv[k]=c0[8]
S=.055
def env(h,sg):  # menor majorante/minorante lipschitz via dijkstra com superfonte
    b=(h if sg>0 else -h); mn=b.min()-1; n=len(h); A=sparse.bmat([[Wm*S,None],[sparse.csr_matrix(b-mn),None]],format='csr') if False else None
    A=sparse.vstack([sparse.hstack([Wm*S,sparse.csr_matrix((n,1))]),sparse.hstack([sparse.csr_matrix(b-mn),sparse.csr_matrix((1,1))])]).tocsr()
    r=dijkstra(A,indices=n)[:n]+mn; return r if sg>0 else -r
h0[fixed]=fv[fixed]; h0[~used]=h0[used].mean()
h=(env(h0,1)+env(h0,-1))/2
# rios: altura minima
rp=np.vstack([r['p'] for r in riv]); rh=np.concatenate([r['h'] for r in riv]); rw=np.concatenate([np.full(len(r['p']),r['w']) for r in riv]); rt=cKDTree(rp)
dd,ii=rt.query(XY); near=dd<rw[ii]+30; br=dd<rw[ii]+14
fl=np.full(NN+M,-1e4); fl[near]=rh[ii][near]+4.5; fl[fixed]=-1e4
h=np.maximum(h,env(fl,-1))
# postos nas rodovias: janelas planas
poi=[]  # tipo,x,z,h,ang,aresta,ponto,cidade
cd=lambda x,z:min(math.hypot(x-c0[4],z-c0[5])-c0[6] for c0 in cities)
hwof=lambda e:9.6 if e['mj'] else 4.0
def nearNode(i,k): n=off[i+1]-off[i]; return min(k,n-1-k)*STEP
def ok_spot(x,z,ei,rad):
    dq=np.hypot(PT[:,0]-x,PT[:,1]-z); 
    for j in np.unique(np.searchsorted(off,np.where(dq<rad)[0],side='right')-1):
        if j!=ei: return False
    _d,_i=rt.query([x,z])
    if _d<rad+rw[_i]+25: return False
    return not any(math.hypot(q[1]-x,q[2]-z)<rad+q[8] for q in poi)
PADR={0:38,1:42,2:32,3:36,4:20,5:26}
def place(t,ei,k,side,city):
    e=edges[ei]; p=e['p']; k=int(np.clip(k,2,len(p)-3)); v=p[k+1]-p[k-1]; v/=np.linalg.norm(v)
    nrm=np.array([-v[1],v[0]])*side; o=hwof(e)+4+PADR[t]; q=p[k]+nrm*o if t!=4 else p[k]
    if t!=4 and not ok_spot(q[0],q[1],ei,PADR[t]+6): return False
    if t!=4 and samp(Hs,q[0],q[1])<1: return False
    poi.append([t,q[0],q[1],0.,math.atan2(-nrm[0],-nrm[1]),ei,k,city,PADR[t]]); return True
for ci,c0 in enumerate(cities):
    want=[1,0,2,1]+([1,3] if c0[2]>4e5 or c0[3] else [])+([1] if c0[2]>1.5e6 else []); slots=[]
    for dd_ in [c0[6]+75+s*105 for s in range(9)]+[c0[6]*f for f in (.85,.7,.55,.4,.25)]:
        for (ei,en) in inc[c0[7]]:
            if len(edges[ei]['p'])*STEP<dd_+110: continue
            for side in (1,-1): slots.append((ei,en,int(dd_/STEP),side))
    for ei,en,k,side in slots:
        if not want: break
        n=len(edges[ei]['p']); k=k if en==0 else n-1-k
        if 3<k<n-4 and place(want[0],ei,k,side,ci): want.pop(0)
    if want: print('sem espaco',c0[0],want)
acP=acT=0.
for ei,e in enumerate(edges):
    n=len(e['p']); L=n*STEP; m=int(L//5200); prf=False
    for s in range(m):
        k=int(n*(s+.5)/m+rng.integers(-20,20)); k=min(max(k,8),n-9)
        if cd(*e['p'][k])<900: continue
        t=0
        if place(t,ei,k,rng.choice([1,-1]),-1):
            a=off[ei]+k; w=range(max(off[ei]+1,a-5),min(off[ei+1]-1,a+6)); hv=h[gid[a]]
            for x in w: fixed[gid[x]]=True; h[gid[x]]=hv
    if e['mj']:
        acP+=L; acT+=L
        if acP>9000 and L>1400:   # Policia Rodoviaria
            for q in (.6,.4,.7,.3):
                if place(5,ei,int(n*q),1,-1): acP=0.; break
        for q in (.27,.5,.75,.38,.62) if acT>8000 and L>1400 else ():
            k=int(n*q); v=e['p'][min(n-1,k+8)]-e['p'][max(0,k-8)]
            if cd(*e['p'][k])>1200 and nearNode(ei,k)>300 and abs(np.linalg.norm(v)/(16*STEP))>.995 and all(math.hypot(q[1]-e['p'][k][0],q[2]-e['p'][k][1])>300 for q in poi):
                place(4,ei,k,1,-1); a=off[ei]+k; acT=0.
                for x in range(a-4,a+5): fixed[gid[x]]=True; h[gid[x]]=h[gid[a]]
                break
h[fixed&(fv>0)]=fv[fixed&(fv>0)]
deg=np.asarray((Wm>0).sum(1)).ravel(); A=(Wm>0).astype(np.float32); inv=1/np.maximum(deg,1)
for _ in range(60):
    q=.5*h+.5*(A@h)*inv; h=np.where(fixed|~used,h,q)
h[used]=((env(h,1)+env(h,-1))/2)[used]
for _ in range(6): h=np.where(~used,h,.5*h+.5*(A@h)*inv)
hh=h[gid]; _bad=[(round(np.abs(np.diff(hh[off[i]:off[i+1]])).max(),1),len(edges[i]['p'])) for i in range(len(edges)) if np.abs(np.diff(hh[off[i]:off[i+1]])).max()>1.6]; print('ingremes',len(_bad),_bad[:20]); print('greide max %',max(np.abs(np.diff(hh[off[i]:off[i+1]])).max()/STEP*100 for i in range(len(edges))), 'p99',np.percentile(np.concatenate([np.abs(np.diff(hh[off[i]:off[i+1]])) for i in range(len(edges))])/STEP*100,99))
for q in poi: q[3]=float(hh[off[q[5]]+q[6]])
sea=samp(np.where(lm>0,1.,0.),PT[:,0],PT[:,1])<.4
bridge=(br[gid]|sea)
# ---------- nomes BR
byn={c0[0]+c0[1]:c0[7] for c0 in cities}
RT=json.load(open(__file__.replace('build_world.py','rotas_br.json')))
GG=nx.MultiGraph()
for i,e in enumerate(edges): e['len']=len(e['p'])*STEP; e['name']=''; GG.add_edge(e['a'],e['b'],key=i,w=e['len'])
Gs=nx.Graph()
for u,v,k,d in GG.edges(keys=True,data=True):
    if not Gs.has_edge(u,v) or Gs[u][v]['w']>d['w']: Gs.add_edge(u,v,w=d['w'],k=k)
for nm,stops in RT:
    ids=[byn[s] for s in stops if s in byn]
    miss=[s for s in stops if s not in byn]
    if miss: print('rota',nm,'sem',miss)
    for a,b in zip(ids[:-1],ids[1:]):
        try: pth=nx.shortest_path(Gs,a,b,weight='w')
        except nx.NetworkXNoPath: continue
        for u,v in zip(pth[:-1],pth[1:]):
            if not edges[Gs[u][v]['k']]['name']: edges[Gs[u][v]['k']]['name']=nm
for e in edges:
    m=e['p'][len(e['p'])//2]; p=Point(LON0+m[0]/KX,LAT0-m[1]/KZ); u=min(UFS,key=lambda t:t[1].distance(p))[0]; e['uf']=u
    if not e['name']: e['name']='Rod. Estadual '+u
    b=bi[int((m[1]+HALF)/(2*HALF)*512),int((m[0]+HALF)/(2*HALF)*512)]
    e['t']=1 if e['mj'] else (3 if (e['name'] in('BR-230','BR-319','BR-163') and b==0) or (e['rk']>=9 and b in(0,5)) else 0)
print(collections.Counter(e['t'] for e in edges))
# ---------- ruas das cidades (grade alinhada a rodovia), t=2 familia 0 / t=4 familia 1
sP=[];sH=[];sB=[];sE=[];so=int(M); hd=np.arctan2(*np.array([ (e['p'][min(i+1,len(e['p'])-1)]-e['p'][max(i-1,0)])[::-1] for e in edges for i in range(len(e['p']))]).T); ht=cKDTree(PT)
pc=np.array([[q[1],q[2]] for q in poi if q[0]!=4]); pr_=np.array([q[8] for q in poi if q[0]!=4]); pt_=cKDTree(pc)
ow=np.concatenate([np.full(len(e['p']),hwof(e)) for e in edges])
for c0 in cities:
    u=dirv(*inc[c0[7]][0]); an=math.atan2(u[1],u[0]); c0.append(an); R=c0[6]; sp=84.
    for fam in(0,1):
        a=an+fam*math.pi/2; d=np.array([math.cos(a),math.sin(a)]); nn=np.array([-d[1],d[0]])
        for k in range(-int(R/sp)-1,int(R/sp)+2):
            o=(k+.5)*sp
            if abs(o)>R-20: continue
            L=math.sqrt(R*R-o*o); L=math.floor(L/12)*12
            if L<40: continue
            t=np.arange(-L,L+.1,12.); q=np.array(c0[4:6])[None]+nn*o+d*t[:,None]
            ok=samp(np.where(lm>0,1.,0.),q[:,0],q[:,1])>.9
            dq,iq=ht.query(q); da=np.abs((hd[iq]-a+math.pi/2)%math.pi-math.pi/2); ok&=~((dq<ow[iq]+26)&(da<.7))
            dp,ip=pt_.query(q,k=min(3,len(pc))); ok&=(dp>pr_[ip]+16).all(1)
            dr,ir=rt.query(q); b=dr<rw[ir]+14
            i=0
            while i<len(q):
                if not ok[i]: i+=1; continue
                j=i
                while j<len(q) and ok[j]: j+=1
                if j-i>=4: sE.append(dict(a=-1,b=-1,o=so,n=j-i,t=2 if fam==0 else 4,nm='',uf=c0[1])); so+=j-i; sP.append(q[i:j]); sH.append(np.full(j-i,c0[8])); sB.append(b[i:j])
                i=j
deg=collections.Counter()
for e in edges: deg[e['a']]+=1; deg[e['b']]+=1
for c0 in cities:   # rodovia que termina na cidade continua como avenida
    if deg[c0[7]]>1: continue
    u=np.array(dirv(*inc[c0[7]][0]),float); u/=np.linalg.norm(u); q=np.array(c0[4:6])[None]-u[None]*np.arange(0,max(60,c0[6]*.9),12.)[:,None]; ok=samp(np.where(lm>0,1.,0.),q[:,0],q[:,1])>.9; n=len(q) if ok.all() else int(np.argmin(ok))
    dp,ip=pt_.query(q); bad=dp<pr_[ip]+12; n=min(n,int(np.argmax(bad)) if bad.any() else n)
    if n>=3: sE.append(dict(a=-1,b=-1,o=so,n=n,t=2,nm='',uf=c0[1])); so+=n; sP.append(q[:n]); sH.append(np.full(n,c0[8])); sB.append(np.zeros(n,bool)); print('avenida',c0[0] if isinstance(c0[0],str) else c0[1],n)
print('ruas',len(sE),so-M)
PT=np.vstack([PT]+sP); hh=np.concatenate([hh]+sH); bridge=np.concatenate([bridge]+sB)
# ---------- grava
meta=dict(half=HALF,n=N,cell=CELL,bn=512,step=STEP,lon0=LON0,lat0=LAT0,kx=KX,kz=KZ,
 nodes=[[round(float(a),2),round(float(b),2),round(float(h[i]),2)] for i,(a,b) in enumerate(NP)],
 edges=[dict(a=e['a'],b=e['b'],o=int(off[i]),n=len(e['p']),t=e['t'],nm=e['name'],uf=e['uf']) for i,e in enumerate(edges)]+sE,
 cities=[dict(n=c0[0],uf=c0[1],pop=int(c0[2]),cap=bool(c0[3]),x=round(c0[4],2),z=round(c0[5],2),r=round(c0[6],1),node=c0[7],h=round(c0[8],2),
   ang=round(c0[9],4)) for c0 in cities],
 poi=[[q[0]]+[round(float(v),3) for v in q[1:5]]+[int(q[5]),int(q[6]),int(q[7]),q[8]] for q in poi],
 rivers=[dict(n=r['n'],w=r['w'],c=len(r['p'])) for r in riv],
 ufs=[dict(uf=u,p=[[round(float(v),0) for v in np.column_stack(P(*np.array(p.simplify(.03).exterior.coords)[:,:2].T)).ravel()] for p in (g.geoms if g.geom_type=='MultiPolygon' else [g]) if p.area>.05]) for u,g in UFS])
hq=np.clip((H+100)*100,0,65535).astype('<u2')
def w(n,b): open(f'{OUT}/{n}.gz','wb').write(gzip.compress(b,9)); print(n,len(b))
w('height.bin',hq.tobytes()); w('biome.bin',bi.tobytes()); w('meta.json',json.dumps(meta,ensure_ascii=False,separators=(',',':')).encode())
w('roads.bin',np.column_stack([PT[:,0],hh,PT[:,1]]).astype('<f4').tobytes()+bridge.astype('u1').tobytes())
w('rivers.bin',np.vstack([np.column_stack([r['p'][:,0],r['h'],r['p'][:,1]]) for r in riv]).astype('<f4').tobytes())
# mapa ilustrado
m=1536; k=N//m; hm=H[::k,::k]; bm=np.asarray(Image.fromarray(bi).resize((m,m),0)); pal=np.array([[38,84,52],[112,128,62],[158,132,82],[58,104,56],[120,146,74],[78,124,92]],np.float32)
col=ndi.gaussian_filter(pal[bm],(6,6,0)); gy,gx_=np.gradient(ndi.gaussian_filter(hm,1)); sh=np.clip(1+(gx_+gy)*.045,.55,1.5)[...,None]
im=np.where(hm[...,None]>0,col*sh,np.array([18,42,66])+np.clip(hm[...,None],-60,0)*.25); inside=raster([BR],m)
im=np.where((inside==0)[...,None]&(hm[...,None]>0),im*.45+18,im); Image.fromarray(np.clip(im,0,255).astype('u1')).save(f'{OUT}/../assets/textures/mapa_brasil.png')
im=Image.fromarray(np.clip(im,0,255).astype('u1')); d=ImageDraw.Draw(im); s=m/(2*HALF)
for e in edges: d.line([((x+HALF)*s,(z+HALF)*s) for x,z in e['p'][::4]],fill={0:(255,230,120),1:(255,90,60),3:(190,120,60)}[e['t']])
for c0 in cities: d.ellipse([(c0[4]+HALF)*s-2,(c0[5]+HALF)*s-2,(c0[4]+HALF)*s+2,(c0[5]+HALF)*s+2],fill='white')
im.save(f'{D}/prev.png')

# ---------- indice espacial (celulas de 256 m): cx,cz,aresta,i0,i1
def runs(pts,offs):
    c=np.floor(pts/256).astype(int); out=[]
    for e,(a,n) in enumerate(offs):
        k=c[a:a+n]; ch=np.r_[0,np.where((np.diff(k,axis=0)!=0).any(1))[0]+1,n]
        for i,j in zip(ch[:-1],ch[1:]): out.append((k[i][0],k[i][1],e,i,j-1))
    return np.array(out,'<i4')
eo=[(int(off[i]),len(e['p'])) for i,e in enumerate(edges)]+[(e['o'],e['n']) for e in sE]
w('runs.bin',runs(PT,eo).tobytes()); ro=np.cumsum([0]+[len(r['p']) for r in riv]); w('rruns.bin',runs(np.vstack([r['p'] for r in riv]),[(int(ro[i]),len(r['p'])) for i,r in enumerate(riv)]).tobytes())

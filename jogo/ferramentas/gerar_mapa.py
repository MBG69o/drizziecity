"""Gera jogo/data/mapa.js a partir dos dados abertos baixados.
Uso: python3 baixar_dados.py <tema> (building, segment, place, division, division_area, land_use, water)
     python3 gerar_mapa.py <pasta com osm/*.json e osm/dem/*.png>
Sistema local: metros, x = leste, z = sul, origem na Av. Joaquim Tete, centro de Canapi."""
import json,math,sys,base64,struct,os
import numpy as np
from PIL import Image
import shapely, shapely.geometry as g
from shapely.strtree import STRtree
from shapely.affinity import rotate,translate
R=sys.argv[1]+'/osm/'
CX,CY=-37.6045,-9.1175; KX=111320*math.cos(math.radians(CY)); KY=110600
def P(c): return ((c[0]-CX)*KX,-(c[1]-CY)*KY)
def proj(s): return shapely.transform(s,lambda a:np.c_[(a[:,0]-CX)*KX,-(a[:,1]-CY)*KY])
J=lambda n:json.load(open(R+n+'.json'))
nm=lambda r:(r.get('names') or {}).get('primary')
geo=lambda r:proj(g.shape(r['geometry']))
muni=[geo(r) for r in J('division_area') if nm(r)=='Canapi'][0]
zone=muni.buffer(4000).intersection(g.box(-10900,-20500,24900,20600))
BX,BZ,W,Hh,C=-11040,-20640,602,690,60          # grade do relevo
# ---------- relevo ----------
z=12;n=2**z; tiles={tuple(map(int,f[:-4].split('_'))):np.asarray(Image.open(R+'dem/'+f).convert('RGB')).astype(float) for f in os.listdir(R+'dem')}
x0=min(k[0] for k in tiles);y0=min(k[1] for k in tiles);x1=max(k[0] for k in tiles);y1=max(k[1] for k in tiles)
M=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256))
for (a,b),t in tiles.items(): M[(b-y0)*256:(b-y0+1)*256,(a-x0)*256:(a-x0+1)*256]=t[...,0]*256+t[...,1]+t[...,2]/256-32768
k=np.exp(-np.arange(-5,6)**2/(2*1.7**2));k/=k.sum()
for ax in(0,1): M=np.apply_along_axis(lambda v:np.convolve(np.pad(v,5,'edge'),k,'valid'),ax,M)
lon=CX+(BX+np.arange(W)*C)/KX; lat=CY-(BZ+np.arange(Hh)*C)/KY
px=((lon+180)/360*n-x0)*256-.5; py=((1-np.arcsinh(np.tan(np.radians(lat)))/math.pi)/2*n-y0)*256-.5
px=np.clip(px,0,M.shape[1]-2);py=np.clip(py,0,M.shape[0]-2)
ix=px.astype(int);iy=py.astype(int);fx=px-ix;fy=(py-iy)[:,None]
E=(M[iy][:,ix]*(1-fx)+M[iy][:,ix+1]*fx)*(1-fy)+(M[iy+1][:,ix]*(1-fx)+M[iy+1][:,ix+1]*fx)*fy
# ---------- agua ----------
ponds=[];streams=[]
gx=BX+np.arange(W)*C; gz=BZ+np.arange(Hh)*C
def el(x,z):
    a=int(np.clip((x-BX)/C,0,W-1));b=int(np.clip((z-BZ)/C,0,Hh-1));return E[b,a]
for r in J('water'):
    s=geo(r)
    if not s.intersects(zone): continue
    if s.geom_type in('Polygon','MultiPolygon'):
        for q in getattr(s,'geoms',[s]):
            q=q.simplify(1.5)
            if q.area<150: continue
            h=float(el(*q.centroid.coords[0])); bb=q.buffer(62)
            for j in range(max(0,int((bb.bounds[1]-BZ)/C)),min(Hh,int((bb.bounds[3]-BZ)/C)+2)):
                for i in range(max(0,int((bb.bounds[0]-BX)/C)),min(W,int((bb.bounds[2]-BX)/C)+2)):
                    if bb.contains(g.Point(gx[i],gz[j])): E[j,i]=h-.35
            ponds.append([nm(r) or '',round(h,1)]+[round(v,1) for c in list(q.exterior.coords)[:-1] for v in c])
    elif 'Line' in s.geom_type:
        s=s.intersection(zone)
        for q in getattr(s,'geoms',[s]):
            if q.geom_type=='LineString' and q.length>30: streams.append([nm(r) or '',{'canal':2,'river':1}.get(r['class'],0)]+[round(v) for c in q.simplify(2).coords for v in c])
b64=lambda b:base64.b64encode(bytes(b)).decode()
# ---------- ruas ----------
WID=[9.5,7,6,5,3.6]
CL=dict(trunk=0,primary=0,secondary=1,tertiary=1,residential=2,unclassified=3,service=3,track=4,path=4,unknown=3)
nodes={};nl=[];edges=[];names=['']
def node(id,p):
    if id not in nodes: nodes[id]=len(nl); nl.append(p)
    return nodes[id]
lines=[];lw=[]
for r in J('segment'):
    if r['subtype']!='road' or r['class'] not in CL: continue
    s=geo(r)
    if not s.intersects(zone): continue
    co=list(s.coords); L=[0]
    for a,b in zip(co,co[1:]): L.append(L[-1]+math.dist(a,b))
    cuts=[]
    for c in r['connectors']:
        t=c['at']*L[-1]; i=min(range(len(co)),key=lambda i:abs(L[i]-t)); cuts.append((i,c['connector_id']))
    cuts.sort(); c=CL[r['class']]; nn=nm(r) or ''
    if c==0 and not nn: nn='BR-316'
    if nn not in names: names.append(nn)
    for (i,a),(j,b) in zip(cuts,cuts[1:]):
        if i==j: continue
        ls=g.LineString(co[i:j+1]).simplify(.7); pts=list(ls.coords)
        edges.append((node(a,co[i]),node(b,co[j]),c,names.index(nn),pts)); lines.append(ls); lw.append(WID[c]/2)
rt=STRtree(lines); lw=np.array(lw)
# ---------- construcoes ----------
def rect(x,z,w,d,a): return translate(rotate(g.box(-w/2,-d/2,w/2,d/2),a,origin=(0,0),use_radians=True),x,z)
blds=[]  # x,z,w,d,ang,flags
def nearroad(s,lim=70):
    i=rt.query_nearest(s,max_distance=lim)
    return int(i[0]) if len(i) else None
for r in J('building'):
    s=geo(r)
    if s.geom_type=='MultiPolygon': s=max(s.geoms,key=lambda q:q.area)
    c=s.centroid
    if s.area<16 or not zone.contains(c): continue
    m=s.minimum_rotated_rectangle; co=list(m.exterior.coords)
    e1=(co[1][0]-co[0][0],co[1][1]-co[0][1]); e2=(co[2][0]-co[1][0],co[2][1]-co[1][1])
    l1,l2=math.hypot(*e1),math.hypot(*e2); sc=math.sqrt(max(.55,s.area/m.area)); l1*=sc;l2*=sc
    x,zz=m.centroid.coords[0]; a1=math.atan2(e1[1],e1[0]); ri=nearroad(m)
    # frente = lado virado para a rua mais proxima; fachada local +z
    if ri is not None:
        q=lines[ri].interpolate(lines[ri].project(m.centroid)); dx,dz=q.x-x,q.y-zz
    else: dx,dz=math.sin(x),math.cos(x)
    best=max(range(4),key=lambda k:math.cos(a1+k*math.pi/2)*dx+math.sin(a1+k*math.pi/2)*dz)
    fa=a1+best*math.pi/2; w,d=(l2,l1) if best%2==0 else (l1,l2)
    fx_,fz_=math.cos(fa),math.sin(fa)
    if min(w,d)<3: 
        w=max(w,3);d=max(d,3)
    blds.append([x,zz,w,d,fa,s.area,ri is not None])
    # separa da pista
    b=blds[-1]
    for _ in range(4):
        rc=rect(b[0],b[1],b[2],b[3],b[4]-math.pi/2); bad=None
        for i in rt.query(rc,predicate='dwithin',distance=6):
            gap=rc.distance(lines[i])-lw[i]-.9
            if gap<-.05 and (bad is None or gap<bad[0]): bad=(gap,i)
        if not bad: break
        q=lines[bad[1]].interpolate(lines[bad[1]].project(g.Point(b[0],b[1]))); vx,vz=b[0]-q.x,b[1]-q.y; L=math.hypot(vx,vz) or 1
        b[0]+=vx/L*(-bad[0])*.7; b[1]+=vz/L*(-bad[0])*.7; b[2]*=.93; b[3]*=.93
    else: blds.pop()
# fileiras geminadas viram casas individuais
cen=np.array([(b[0],b[1]) for b in blds]); tr=STRtree([g.Point(c) for c in cen]); out2=[]
for b in blds:
    dens=len(tr.query(g.Point(b[0],b[1]).buffer(60),predicate='intersects')); x,zz,w,d,fa,ar,rr=b
    town=dens>=9; k=1
    if town and w>12.5 and ar<700: k=max(2,round(w/7.5))
    tx,tz=-math.sin(fa),math.cos(fa)
    for i in range(k):
        o=(i-(k-1)/2)*w/k; out2.append([x+tx*o,zz+tz*o,w/k,d,fa,1 if town else 0])
blds=out2
# ---------- lugares ----------
LUG=[l.strip().split('|') for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'lugares.txt'),encoding='utf8') if l.strip() and l[0]!='#']
places=[];used=set()
for nome,tipo,lo,la in LUG:
    x,zz=P((float(lo),float(la)))
    if tipo in('igreja','capela','escola','prefeitura','hospital','forum','camara','mercado','ginasio','delegacia','prf','posto','hotel'):
        mw,md={'igreja':(13,26),'capela':(7,12),'escola':(26,18),'prefeitura':(20,15),'hospital':(28,18),'forum':(16,13),'camara':(14,12),'mercado':(24,18),'ginasio':(34,24),'delegacia':(14,11),'prf':(18,11),'posto':(24,20),'hotel':(14,13)}[tipo]
        best=None;im=None
        # procura um lote perto do ponto, de frente para a rua e sem invadir pistas
        for ii in rt.query(g.Point(x,zz).buffer(170)):
            ln=lines[ii]
            for t in np.arange(0,ln.length,5):
                p=ln.interpolate(t);p2=ln.interpolate(min(ln.length,t+1));p1=ln.interpolate(max(0,min(ln.length,t+1)-1));vx,vz=p2.x-p1.x,p2.y-p1.y;L=math.hypot(vx,vz)
                if L<1e-6: continue
                vx/=L;vz/=L
                for sd in(1,-1):
                    off=lw[ii]+(3 if tipo!='posto' else 1.5)+md/2; cx,cz=p.x-vz*sd*off,p.y+vx*sd*off
                    sc=math.hypot(cx-x,cz-zz)
                    if best and sc>=best[0]: continue
                    rc=rect(cx,cz,mw,md,math.atan2(-vx*sd,vz*sd)-math.pi/2)
                    if any(rc.distance(lines[j])<lw[j]+1 for j in rt.query(rc.buffer(6))): continue
                    if any(rc.distance(o)<1 for o in im or [] ) : continue
                    if any(math.hypot(q[2]-cx,q[3]-cz)<(max(q[5],q[6])+max(mw,md))/2+1 for q in places if len(q)>5): continue
                    best=(sc,cx,cz,math.atan2(-vx*sd,vz*sd))
        if best:
            _,cx,cz,fa=best; rc=rect(cx,cz,mw,md,fa-math.pi/2)
            keep=[]
            for i,b in enumerate(blds):
                if i in used or abs(b[0]-cx)>60 or abs(b[1]-cz)>60 or not rc.intersects(rect(b[0],b[1],b[2],b[3],b[4]-math.pi/2)): keep.append(b)
            if not used: blds=keep
            else:
                rm=[i for i,b in enumerate(blds) if i not in used and abs(b[0]-cx)<=60 and abs(b[1]-cz)<=60 and rc.intersects(rect(b[0],b[1],b[2],b[3],b[4]-math.pi/2))]
                for i in rm: blds[i][5]=9
            places.append([nome,tipo,round(cx,1),round(cz,1),round(fa,3),mw,md]); continue
        print('sem lote',nome)
    if tipo in('campo','cemiterio','praca','local'): places.append([nome,tipo,round(x,1),round(zz,1),0]); continue
    c=[i for i,b in enumerate(blds) if i not in used and b[5]!=9 and math.hypot(b[0]-x,b[1]-zz)<300 and b[2]>3.5]
    if not c: print('sem casa',nome); places.append([nome,'local',round(x,1),round(zz,1),0]); continue
    i=min(c,key=lambda i:math.hypot(blds[i][0]-x,blds[i][1]-zz)); used.add(i); b=blds[i]; b[5]=2
    b[2]=max(b[2],5); places.append([nome,tipo,round(b[0],1),round(b[1],1),round(b[4],3),round(b[2],1),round(b[3],1)])
blds=[b for b in blds if b[5]!=9]
for r in J('land_use'):
    s=geo(r); c=s.centroid
    t={'pitch':'campo','stadium':'campo','cemetery':'cemiterio','park':'praca','plaza':'praca'}.get(r['class'])
    if t and zone.contains(c) and s.geom_type=='Polygon': places.append([nm(r) or {'campo':'Campo de futebol','cemiterio':'Cemitério','praca':'Praça'}[t],t,round(c.x,1),round(c.y,1),0]+[[round(v,1) for q in s.simplify(.5).exterior.coords[:-1] for v in q]])
towns=[]
for r in J('division'):
    p=g.Point(P(r['geometry']['coordinates'])); r['names']['primary']=nm(r).replace('Padrew','Padre')
    if r['subtype']=='locality' and zone.contains(p): towns.append([nm(r),r.get('class'),round(p.x),round(p.y),1 if muni.contains(p) else 0])
towns+=[['Queimada dos Birotas','hamlet',10995,2470,1],['Mutirão','bairro',840,350,1],['Centro','bairro',40,20,1],['Lagoa do Couro','bairro',-700,-250,1]]
# ---------- locais ficticios da historia, em terreno livre ----------
for nome,tipo,x,zz,w,d in [('Sítio da Vó Zefinha','sitio',-250,-1150,44,40),('Fazenda Boca da Noite','fazenda',2500,-1050,110,90),('Pista de Pouso da Fazenda','pista',2900,-1500,34,520),('Galpão da Água Boa','galpao',1950,560,60,46),('Parque de Vaquejada','vaquejada',-1700,-900,46,170)]:
    best=None
    for dx in range(-700,701,50):
        for dz in range(-700,701,50):
            X,Z_=x+dx,zz+dz; c=g.Point(X,Z_); i=rt.query_nearest(c)[0]; q=lines[i].interpolate(lines[i].project(c)); a0=math.atan2(q.y-Z_,q.x-X)
            for k in range(4 if w!=d else 1):
                fa=a0+k*math.pi/4; rc=rect(X,Z_,w,d,fa-math.pi/2); far=min(rc.distance(lines[j])-lw[j] for j in [rt.query_nearest(rc)[0]])
                if far<5: continue
                if any(math.hypot(p[2]-X,p[3]-Z_)<(max(w,d)+120)/2 for p in places): continue
                hs=[float(el(*rc.exterior.interpolate(t,True).coords[0])) for t in np.arange(0,1,.1)]
                sc=(max(hs)-min(hs))*14+far*(2 if tipo!='pista' else .5)+math.hypot(dx,dz)*.05
                if best is None or sc<best[0]: best=(sc,X,Z_,fa,sum(hs)/len(hs),rc)
    _,X,Z_,fa,h,rc=best; bb_=rc.buffer(66)
    for j in range(Hh):
        if abs(gz[j]-Z_)>400: continue
        for i in range(W):
            if abs(gx[i]-X)<=400 and bb_.contains(g.Point(gx[i],gz[j])): E[j,i]=h
    blds=[b for b in blds if not rc.buffer(4).contains(g.Point(b[0],b[1]))]
    places.append([nome,tipo,round(X,1),round(Z_,1),round(fa,3),w,d]); print(places[-1],best[0])
# ---------- saida ----------
q=np.round((E-200)*10).astype(int); out=bytearray()
for row in q:
    p=0
    for v in row:
        d=int(v)-p; p=int(v)
        if -127<=d<=127: out+=struct.pack('b',d)
        else: out+=struct.pack('<bh',-128,int(v))

bb=bytearray()
for x,zz,w,d,fa,f in blds: bb+=struct.pack('<iiBBhB',round(x*10),round(zz*10),min(255,round(w*5)),min(255,round(d*5)),round(((fa+math.pi)%(2*math.pi)-math.pi)*10000),f)
eb=bytearray();
for a,b,c,nn,pts in edges:
    eb+=struct.pack('<HHBHH',a,b,c,nn,len(pts)); px_,pz_=round(pts[0][0]*5),round(pts[0][1]*5); eb+=struct.pack('<ii',px_,pz_)
    for q in pts[1:]:
        X,Zz=round(q[0]*5),round(q[1]*5)
        dx,dz=X-px_,Zz-pz_
        if abs(dx)>32000 or abs(dz)>32000: raise SystemExit('delta grande')
        eb+=struct.pack('<hh',dx,dz); px_,pz_=X,Zz
bd=[round(v) for c in muni.simplify(20).exterior.coords for v in c]
D=dict(relevo=dict(x=BX,z=BZ,w=W,h=Hh,c=C,b=b64(out)),casas=b64(bb),nCasas=len(blds),vias=b64(eb),nVias=len(edges),nNos=len(nl),nomes=names,lugares=places,povoados=towns,acudes=ponds,riachos=streams,limite=bd)
open(sys.argv[2],'w',encoding='utf8').write('// Gerado por ferramentas/gerar_mapa.py. Dados: Overture Maps / © colaboradores do OpenStreetMap (ODbL), relevo AWS Terrain Tiles.\nwindow.MAPA='+json.dumps(D,ensure_ascii=False,separators=(',',':'))+';\n')
print('casas',len(blds),'vias',len(edges),'nos',len(nl),'povoados',len(towns),'lugares',len(places),'acudes',len(ponds),'riachos',len(streams),'relevo',E.min(),E.max(),el(0,0))
print([(t[0],t[2],t[3]) for t in towns]); print([(p[0],float(p[2]),float(p[3])) for p in places if p[1] in('escola','campo','cemiterio','praca','oficina','armas','bar')])

"""Gera jogo/data/mapa.js a partir dos dados abertos baixados.
Uso: python3 baixar_dados.py <tema> (building, segment, place, address, division, division_area, land_use, land, water, infrastructure)
     python3 satelite.py  (cor do chao, agua e mata; grava osm/sat.npz)
     python3 alturas.py   (altura dos predios; grava osm/alt.npz)
     python3 gerar_mapa.py <pasta com osm/*.json e osm/dem/*.png>
Sistema local: metros, x = leste, z = sul, origem na Av. Joaquim Tete, centro de Canapi."""
import json,math,sys,base64,struct,os,re,unicodedata,collections as C_
import numpy as np
from PIL import Image
import shapely, shapely.geometry as g
from shapely.strtree import STRtree
from shapely.affinity import rotate,translate
from shapely import ops
from shapely.ops import unary_union
from scipy import ndimage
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
S_=np.load(R+'sat.npz'); f_=lambda k:S_[k].astype(float); w_=((f_('07B03')-f_('07B11'))/(f_('07B03')+f_('07B11'))>.02)|((f_('11B03')-f_('11B11'))/(f_('11B03')+f_('11B11'))>.02)|((f_('12B03')-f_('12B11'))/(f_('12B03')+f_('12B11'))>.02)
w_&=(f_('07B08')<2300); PO=[g.Polygon(list(zip(q[2::2],q[3::2]))) for q in ponds]; pt_=STRtree(PO); lb,_=ndimage.label(w_); ns=0
for i,sl in enumerate(ndimage.find_objects(lb)):
    m=lb[sl]==i+1; n=int(m.sum())
    if n<10: continue
    zz,xx=np.nonzero(m); s=unary_union([g.box(-11070+(sl[1].start+a)*10-.5,-20670+(sl[0].start+b)*10-.5,-11070+(sl[1].start+a)*10+10.5,-20670+(sl[0].start+b)*10+10.5) for a,b in zip(xx,zz)]).buffer(-5).buffer(9).buffer(-5).simplify(2.5)
    q=max(getattr(s,'geoms',[s]),key=lambda q:q.area)
    if q.area<700 or not zone.contains(q.centroid) or len(pt_.query(q,predicate='intersects')): continue
    if q.length**2/q.area>90: continue
    h=float(el(*q.centroid.coords[0])); bb=q.buffer(45); ns+=1
    for j in range(max(0,int((bb.bounds[1]-BZ)/C)),min(Hh,int((bb.bounds[3]-BZ)/C)+2)):
        for k in range(max(0,int((bb.bounds[0]-BX)/C)),min(W,int((bb.bounds[2]-BX)/C)+2)):
            if bb.contains(g.Point(gx[k],gz[j])): E[j,k]=h-.35
    ponds.append(['',round(h,1)]+[round(v,1) for c in list(q.exterior.coords)[:-1] for v in c])
print('acudes do satelite',ns,'total',len(ponds))
b64=lambda b:base64.b64encode(bytes(b)).decode()
# ---------- enderecos oficiais ----------
AC=dict(jose='José',sao='São',joao='João',antonio='Antônio',sonia='Sônia',eupidio='Eupídio',florencio='Florêncio',tenorio='Tenório',brandao='Brandão',pompilio='Pompílio',basilio='Basílio',sebastiao='Sebastião',leoncio='Leôncio',jaco='Jacó',inacio='Inácio',antao='Antão',acougue='Açougue',riacho='Riacho',sitio='Sítio',mauricio='Maurício',ze='Zé',gloria='Glória',
 miuda='Miúda',birotas='Birotas',pe='Pé',caititu='Caititu',boqueirao='Boqueirão',mundubim='Mundubim',carie='Carié',piaui='Piauí',dagua="d'Água",impoeira='Impoeira',onca='Onça',palha='Palha',varzea='Várzea',poco='Poço',castanho='Castanho',cedro='Cedro',capia='Capiá',lagoa='Lagoa',uniao='União',maracuja='Maracujá',mundau='Mundaú',mocambo='Mocambo',assentamento='Assentamento',santa='Santa',fe='Fé',coracao='Coração',paca='Paca',pilao='Pilão',darco="d'Arco",sertania='Sertânia',promissao='Promissão',ouricurizal='Ouricurizal',uricurizal='Ouricurizal',augostinho='Agostinho',caldeirao='Caldeirão',exu='Exu',negras='Negras',conceicao='Conceição',praca='Praça',tete='Tetê',joaquim='Joaquim',elizeu='Elizeu',jibóia='Jibóia',jiboia='Jibóia',jatoba='Jatobá',fumaca='Fumaça',gravata='Gravatá',colegio='Colégio',eudete='Eudete',alcantara='Alcântara',estevao='Estevão',serrote='Serrote',gaia='Gaia',veia='Véia',itaiba='Itaíba',claudio='Cláudio',lucia='Lúcia',cicero='Cícero',monsenhor='Monsenhor',andre='André',emilio='Emílio',helio='Hélio',agua='Água',agu='Água',aguas='Águas',olho='Olho',craibinhas='Craibinhas',craibas='Craíbas',joana='Joana',fernandes='Fernandes',serra='Serra',limoeiro='Limoeiro',mandacaru='Mandacaru',bastiao='Bastião',vicencia='Vicência',ligeiro='Ligeiro',setembro='Setembro',fereira='Ferreira',igreja='Igreja',alvino='Alvino',manoel='Manoel',arnaldo='Arnaldo',s='S.',f='F.',b='B.',a='A.',l='L.',lou='Lou')
def bonito(t):
    t=re.sub(r'\(OU .*|\(ou .*','',re.sub(r'\s+',' ',t)).strip(); o=[]
    for i,w in enumerate(t.lower().split(' ')): o.append(w if i and w in('de','da','do','das','dos','e','para','que','vai','pro') else AC.get(w,w.capitalize()))
    return ' '.join(o)
ADR=[((a['street'] or '').strip(),g.Point(P(a['geometry']['coordinates']))) for a in J('address')]; ADR=[(s,p) for s,p in ADR if zone.contains(p)]
at=STRtree([p for _,p in ADR]); urb=[bool(re.match('RUA|AVENIDA|TRAVESSA|PRACA|BECO',s)) for s,_ in ADR]
# ---------- construcoes: contorno real ----------
RAW=[]
for r in J('building'):
    s=geo(r)
    if s.geom_type=='MultiPolygon': s=max(s.geoms,key=lambda q:q.area)
    if s.area<11 or not zone.contains(s.centroid): continue
    RAW.append((s,nm(r)))
bt=STRtree([s for s,_ in RAW])
# ---------- ruas ----------
WID=[9.5,7,6,5,3.6]
CL=dict(trunk=0,primary=0,secondary=1,tertiary=1,residential=2,unclassified=3,service=3,track=4,path=4,unknown=3)
nodes={};nl=[];names=[''];SEG=[]
def node(id,p):
    if id not in nodes: nodes[id]=len(nl); nl.append(p)
    return nodes[id]
for r in J('segment'):
    if r['subtype']!='road' or r['class'] not in CL: continue
    s=geo(r)
    if not s.intersects(zone): continue
    co=list(s.coords); L=[0]
    for a,b in zip(co,co[1:]): L.append(L[-1]+math.dist(a,b))
    cuts=[]
    for c in r['connectors']:
        t=c['at']*L[-1]; i=min(range(len(co)),key=lambda i:abs(L[i]-t)); cuts.append((i,c['connector_id']))
    cuts.sort(); c=CL[r['class']]; nn=nm(r) or ''; pv=(r.get('road_surface') or [{}])[0].get('value')
    if c==2 and pv in('unpaved','dirt'): c=3
    if c==0 and not nn: nn='BR-316'
    for (i,a),(j,b) in zip(cuts,cuts[1:]):
        if i!=j: SEG.append([node(a,co[i]),node(b,co[j]),c,nn,co[i:j+1]])
# ruas que existem no satelite e ainda faltam nos dados abertos (tracadas a mao sobre a imagem)
FALTA=[(3,[(-277,87),(-325,167),(-273,185),(-230,203)]),(3,[(-273,88),(-230,122),(-183,153)]),(3,[(-203,44),(-230,122),(-273,185)]),(3,[(-183,153),(-230,203)]),(3,[(-277,87),(-262,33)]),
 (3,[(-1437,-392),(-1413,-543),(-1473,-553),(-1487,-423),(-1437,-410),(-1373,-393),(-1357,-527),(-1413,-543)]),(3,[(-1413,-322),(-1413,-273),(-1387,-240),(-1377,-133),(-1357,20),(-1327,153),(-1327,260),(-1303,372)]),(3,[(-1413,-273),(-1220,-227),(-1200,-257)])]
for c,pts in FALTA:
    ids=[]
    for q in pts:
        if id(q) and ('m',q) in nodes: ids.append((nodes[('m',q)],q)); continue
        best=min(((g.LineString(e[4]).distance(g.Point(q)),k) for k,e in enumerate(SEG)),key=lambda t:t[0])
        if best[0]<22: # encosta na rua que ja existe, dividindo-a
            e=SEG[best[1]]; ln=g.LineString(e[4]); t=ln.project(g.Point(q)); p=ln.interpolate(t).coords[0]
            if t<4: ids.append((e[0],nl[e[0]]))
            elif t>ln.length-4: ids.append((e[1],nl[e[1]]))
            else:
                n=node(('m',q),p); co=e[4]; ac=0; A_=[co[0]]; B_=[]
                for a,b in zip(co,co[1:]):
                    d=math.dist(a,b)
                    if not B_ and ac+d>=t: A_.append(p); B_=[p,b]
                    elif B_: B_.append(b)
                    else: A_.append(b)
                    ac+=d
                SEG[best[1]]=[e[0],n,e[2],e[3],A_]; SEG.append([n,e[1],e[2],e[3],B_]); ids.append((n,p))
        else: ids.append((node(('m',q),q),q))
    for (a,p),(b,q) in zip(ids,ids[1:]):
        if a!=b: SEG.append([a,b,c,'',[p,q]])
print('trechos',len(SEG))
# o eixo vai para o meio do vao real entre as casas; a largura e a que cabe com calcada
def vao(x,z,nx,nz):
    o=[]
    for s in(1,-1):
        l=g.LineString([(x,z),(x+nx*15*s,z+nz*15*s)]); m=15.
        for i in bt.query(l,predicate='intersects'): m=min(m,max(0,g.Point(x,z).distance(RAW[i][0].intersection(l))))
        o.append(m)
    return o
nd=C_.defaultdict(list); AM=[]
for e in SEG:
    ln=g.LineString(e[4]); n=max(2,int(ln.length/7)+1); T=[ln.length*i/(n-1) for i in range(n)]; Q=[]
    cid=len(bt.query(ln.buffer(16),predicate='intersects'))>0
    for t in T:
        a=ln.interpolate(max(0,t-1.5));b=ln.interpolate(min(ln.length,t+1.5));p=ln.interpolate(t);l=math.hypot(b.x-a.x,b.y-a.y) or 1;nx,nz=-(b.y-a.y)/l,(b.x-a.x)/l
        u,v=vao(p.x,p.y,nx,nz) if cid and e[2]<4 else (15,15)
        nec=WID[e[2]]/2+(1.7 if e[2]<3 else .5)
        d=0
        if u+v<30 and u+v>4.5:
            if u<nec or v<nec: d=(u-v)/2 if u+v<2*nec else (nec-v if v<nec else u-nec)
            d=max(-3.5,min(3.5,d))
        Q.append([p.x,p.y,nx,nz,d,u+v])
    d=np.array([q[4] for q in Q]); k=np.ones(5)/5; d=np.convolve(np.pad(d,2,'edge'),k,'valid')
    for q,v in zip(Q,d): q[4]=v
    AM.append((T,Q)); nd[e[0]].append((Q[0][2]*d[0],Q[0][3]*d[0])); nd[e[1]].append((Q[-1][2]*d[-1],Q[-1][3]*d[-1]))
nv={k:tuple(np.mean(v,0)) for k,v in nd.items()}
edges=[];lines=[];lw=[];cor=[]
for e,(T,Q) in zip(SEG,AM):
    L=T[-1] or 1; pts=[]; a0,b0=nv[e[0]],nv[e[1]]; r=min(18,L/2)
    for t,q in zip(T,Q):
        fa=max(0,1-t/r);fb=max(0,1-(L-t)/r);m=max(0,1-fa-fb); pts.append((q[0]+q[2]*q[4]*m+a0[0]*fa+b0[0]*fb,q[1]+q[3]*q[4]*m+a0[1]*fa+b0[1]*fb))
    ls=g.LineString(pts).simplify(.35); co=list(ls.coords); c=e[2]
    liv=sorted(q[5] for q in Q); f=liv[int(len(liv)*.15)]; w=WID[c]
    if f<30: w=min([9.5,8.5,8,6.5,3.6][c],max([8,5.6,4.6,3.8,3][c],f-(3.6 if c<3 else 1.4))) if c<4 else w
    # nome oficial pelos enderecos encostados na rua
    nn=e[3]
    if not nn and c<4:
        ct=C_.Counter(ADR[i][0] for i in at.query(ls.buffer(14),predicate='intersects') if urb[i] and 'SEM DENOM' not in ADR[i][0])
        if ct:
            k,v=ct.most_common(1)[0]
            if v>=2 and v>=.4*sum(ct.values()): nn=bonito(k)
    if nn not in names: names.append(nn)
    w=round(w*10)/10; edges.append((e[0],e[1],c,names.index(nn),co,w)); lines.append(ls); lw.append(w/2)
rt=STRtree(lines); lw=np.array(lw)
print('ruas com nome',sum(e[3]>0 for e in edges),'nomes',len(names))
# ---------- casas ----------
def rect(x,z,w,d,a): return translate(rotate(g.box(-w/2,-d/2,w/2,d/2),a,origin=(0,0),use_radians=True),x,z)
R_=lambda b:rect(b[0],b[1],b[2],b[3],b[4]-math.pi/2)
def nearroad(s,lim=70):
    i=rt.query_nearest(s,max_distance=lim); return int(i[0]) if len(i) else None
def corta(b,o,folga=0.0):
    """Recorta o retangulo b (pela parede mais barata) ate sair de cima de o. Falso se nao sobrar casa."""
    fa=b[4]; ux,uz=-math.sin(fa),math.cos(fa); vx,vz=math.cos(fa),math.sin(fa); it=R_(b).intersection(o)
    if it.is_empty or it.area<.02: return True
    c=np.vstack([np.array(q.exterior.coords) for q in getattr(it,'geoms',[it]) if q.geom_type=='Polygon'] or [np.zeros((0,2))])
    if not len(c): return True
    a=(c[:,0]-b[0])*ux+(c[:,1]-b[1])*uz; f=(c[:,0]-b[0])*vx+(c[:,1]-b[1])*vz; w,d=b[2],b[3]
    op=[(w/2-a.min(),'w',-1),(a.max()+w/2,'w',1),(d/2-f.min(),'d',-1),(f.max()+d/2,'d',1)]
    op=[(q+folga,k,s,(q+folga)/(w if k=='w' else d)) for q,k,s in op]; q,k,s,pr=min(op,key=lambda t:t[3])
    if k=='w':
        if w-q<2.8: return False
        b[2]-=q; b[0]+=ux*q/2*s; b[1]+=uz*q/2*s
    else:
        if d-q<2.8: return False
        b[3]-=q; b[0]+=vx*q/2*s; b[1]+=vz*q/2*s
    return True
def faixa(i): return lines[i].buffer(lw[i]+(1.75 if edges[i][2]<3 else .7))
FX=[faixa(i) for i in range(len(lines))]; ft=STRtree(FX)
def solta(b):
    for _ in range(4):
        rc=R_(b); q=[i for i in ft.query(rc,predicate='intersects') if FX[i].intersection(rc).area>.05]
        if not q: return True
        i=max(q,key=lambda i:FX[i].intersection(rc).area)
        if not corta(b,FX[i],.05): return False
    rc=R_(b); return not any(FX[i].intersection(rc).area>.5 for i in ft.query(rc,predicate='intersects'))
blds=[]; perd=0
def casa(m,area,x=None):
    co=list(m.exterior.coords); e1=(co[1][0]-co[0][0],co[1][1]-co[0][1]); e2=(co[2][0]-co[1][0],co[2][1]-co[1][1]); l1,l2=math.hypot(*e1),math.hypot(*e2); sc=math.sqrt(max(.6,min(1,area/m.area))); l1*=sc;l2*=sc
    x,zz=m.centroid.coords[0]; a1=math.atan2(e1[1],e1[0]); ri=nearroad(m)
    if ri is not None: q=lines[ri].interpolate(lines[ri].project(m.centroid)); dx,dz=q.x-x,q.y-zz
    else: dx,dz=math.sin(x),math.cos(x)
    best=max(range(4),key=lambda k:math.cos(a1+k*math.pi/2)*dx+math.sin(a1+k*math.pi/2)*dz); fa=a1+best*math.pi/2; w,d=(l2,l1) if best%2==0 else (l1,l2)
    return [x,zz,max(w,3),max(d,3),fa,area,ri is not None]
for s,_ in RAW:
    b=casa(s.minimum_rotated_rectangle,s.area)
    if solta(b): blds.append(b)
    else: perd+=1
print('casas reais',len(RAW),'sem espaco',perd)
# enderecos sem construcao mapeada ganham uma casa no ponto oficial
bx=STRtree([R_(b) for b in blds]); nov=[]; gr=C_.defaultdict(list)
for (st,p) in ADR:
    if len(bx.query(p,predicate='dwithin',distance=11)): continue
    if any(math.hypot(p.x-q[0],p.y-q[1])<9.5 for i in(-1,0,1) for j in(-1,0,1) for q in gr[(int(p.x//10)+i,int(p.y//10)+j)]): continue
    h=(abs(math.sin(p.x*12.9+p.y*78.2))*43758.5)%1; w,d=6+h*2.5,8+((h*7)%1)*3; ri=nearroad(p,60)
    if ri is not None:
        q=lines[ri].interpolate(lines[ri].project(p)); vx,vz=p.x-q.x,p.y-q.y; l=math.hypot(vx,vz)
        if l<.3: continue
        vx/=l;vz/=l; r=max(l,lw[ri]+1.9+d/2 if l<14 else l); b=[q.x+vx*r,q.y+vz*r,w,d,math.atan2(-vz,-vx),w*d,True]
    else: b=[p.x,p.y,w,d,h*6.28,w*d,False]
    if any(R_(b).intersects(bx.geometries[i]) for i in bx.query(R_(b))): continue
    if solta(b) and b[2]>4 and b[3]>4: nov.append(b); gr[(int(p.x//10),int(p.y//10))].append((b[0],b[1]))
print('casas novas por endereco',len(nov)); blds+=nov
# telhados claros grandes vistos do satelite e sem contorno
SAT=np.load(R+'sat.npz'); SX,SZ=-11070,-20670; sb={k:SAT[k].astype(float) for k in SAT.files}
cl=(sb['12B02']>2700)&(sb['12B02']/sb['12B04']>.78); lb,nlb=ndimage.label(cl); gal=[]; bx=STRtree([R_(b) for b in blds])
for i,sl in enumerate(ndimage.find_objects(lb)):
    m=lb[sl]==i+1; n=int(m.sum())
    if not 5<=n<=60: continue
    zz,xx=np.nonzero(m); X=SX+(sl[1].start+xx+.5)*10; Z=SZ+(sl[0].start+zz+.5)*10; cx,cz=X.mean(),Z.mean(); p=g.Point(cx,cz)
    if not zone.contains(p) or len(at.query(p,predicate='dwithin',distance=350))<12 or bx.query(p.buffer(9),predicate='intersects').size: continue
    co=np.cov(np.vstack([X,Z])) if n>2 else np.eye(2); v,ve=np.linalg.eigh(co+np.eye(2)*8.3); a=math.atan2(ve[1,1],ve[0,1]); l,wi=[max(9,min(45,math.sqrt(q*12)*.85)) for q in(v[1],v[0])]
    b=casa(rect(cx,cz,l,wi,a),l*wi)
    if solta(b): gal.append(b)
print('galpoes do satelite',len(gal)); blds+=gal
# construcoes que o Open Buildings 2.5D ve e que nao tem contorno nem endereco
AL=np.load(R+'alt.npz'); PR,AT=AL['P'],AL['A']; lb,_=ndimage.label(PR>128); bx=STRtree([R_(b) for b in blds]); no3=[]
for i,sl in enumerate(ndimage.find_objects(lb)):
    m=lb[sl]==i+1; n=int(m.sum())
    if not 9<=n<=400: continue
    zz,xx=np.nonzero(m); X=SX+(sl[1].start+xx+.5)*2; Z=SZ+(sl[0].start+zz+.5)*2; p=g.Point(X.mean(),Z.mean())
    if not zone.contains(p) or bx.query(g.MultiPoint(np.c_[X,Z]).buffer(2.5),predicate='intersects').size: continue
    if not len(at.query(p,predicate='dwithin',distance=400)): continue # longe de qualquer endereco: pedra, tanque, sombra
    b=casa(unary_union([g.box(a-1,c-1,a+1,c+1) for a,c in zip(X,Z)]).minimum_rotated_rectangle,n*4*.85)
    if solta(b) and b[2]>3.5 and b[3]>3.5: no3.append(b)
print('construcoes novas do Open Buildings',len(no3)); blds+=no3
# fileiras geminadas viram casas individuais
cen=np.array([(b[0],b[1]) for b in blds]); tr=STRtree([g.Point(c) for c in cen]); out2=[]
for b in blds:
    dens=len(tr.query(g.Point(b[0],b[1]),predicate='dwithin',distance=60)); x,zz,w,d,fa,ar,rr=b
    town=dens>=9; k=1
    if town and w>12.5 and ar<700: k=max(2,round(w/7.5))
    tx,tz=-math.sin(fa),math.cos(fa)
    for i in range(k):
        o=(i-(k-1)/2)*w/k; out2.append([x+tx*o,zz+tz*o,w/k,d,fa,1 if town else 0])
blds=out2
def separa(blds):
    """Nenhuma casa atravessa outra: a menor cede a parede."""
    G=[R_(b) for b in blds]; t=STRtree(G); q=t.query(G,predicate='intersects'); mort=set(); n=0
    for i,j in q.T:
        if i>=j or i in mort or j in mort: continue
        a,b=R_(blds[i]),R_(blds[j]); it=a.intersection(b).area
        if it<.3: continue
        k,o=(i,b) if (a.area<b.area and blds[i][5]<2) or blds[j][5]>=2 else (j,a); n+=1
        if blds[k][5]>=2: continue
        if it>.75*R_(blds[k]).area or not corta(blds[k],o,.02): mort.add(k)
    print('casas separadas',n,'repetidas',len(mort)); return [b for i,b in enumerate(blds) if i not in mort]
blds=separa(blds)
# ---------- lugares ----------
LUG=[l.strip().split('|') for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'lugares.txt'),encoding='utf8') if l.strip() and l[0]!='#']
DIM={'igreja':(13,26),'capela':(7,12),'escola':(26,18),'prefeitura':(20,15),'hospital':(28,18),'forum':(16,13),'camara':(14,12),'mercado':(24,18),'ginasio':(34,24),'delegacia':(14,11),'prf':(18,11),'posto':(24,20),'hotel':(14,13)}
places=[];LG=[];NOM={n:s for s,n in RAW if n}
def limpa(rc,marg=0):
    global blds
    nb=[]
    for b in blds:
        if b[5]<2 and abs(b[0]-rc.centroid.x)<70 and abs(b[1]-rc.centroid.y)<70:
            it=R_(b).intersection(rc).area
            if it>.05 and (it>.45*b[2]*b[3] or not corta(b,rc,.1)): continue
        nb.append(b)
    blds=nb
def livre(rc,f=.4):
    X,Z=rc.centroid.x,rc.centroid.y
    return not any(FX[i].intersection(rc).area>f for i in ft.query(rc,predicate='intersects')) and not any(len(q)>5 and abs(q[2]-X)<70 and abs(q[3]-Z)<70 and rc.distance(R_([q[2],q[3],q[5],q[6],q[4]]))<.6 for q in places)
for it in LUG:
    nome,tipo,lo,la=it[:4]; x,zz=P((float(lo),float(la)))
    if not zone.contains(g.Point(x,zz)): print('fora',nome); continue
    if len(it)>6: # medida e rumo certos (graus), conferidos na imagem
        fa=math.radians(float(it[6])); w,d=float(it[4]),float(it[5]); b=[x,zz,w,d,fa,3]
        if not solta(b): print('nao cabe',nome); continue
        limpa(R_(b)); places.append([nome,tipo,round(b[0],1),round(b[1],1),round(fa,3),round(b[2],1),round(b[3],1)]); continue
    if tipo in DIM:
        mw,md=DIM[tipo]; best=None
        if tipo=='escola' and max(abs(x),abs(zz))>1300 and 'Fonseca' not in nome and 'Ananete' not in nome and 'Pastora' not in nome: mw,md=17,11 # escola de sitio e menor
        if tipo=='mercado' or (tipo=='ginasio' and 'Jaburu' in nome): mw,md=16,13
        # 1) o predio verdadeiro que esta no ponto, se tiver tamanho para isso
        cand=[s for n,s in NOM.items() if n.replace('Municipal ','Presidente ')==nome] or [RAW[i][0] for i in bt.query(g.Point(x,zz),predicate='dwithin',distance=32) if RAW[i][0].area>.42*mw*md]
        for s in sorted(cand,key=lambda s:s.distance(g.Point(x,zz))-min(4,s.area/90)):
            b=casa(s.minimum_rotated_rectangle,s.area); b[2]=min(max(b[2],mw*.72),mw*1.6); b[3]=min(max(b[3],md*.72),md*1.6)
            # a frente e o lado mais perto do ponto do endereco (onde fica a porta)
            fr=lambda k:math.hypot(b[0]+math.cos(b[4]+k*math.pi/2)*(b[2] if k%2 else b[3])/2-x,b[1]+math.sin(b[4]+k*math.pi/2)*(b[2] if k%2 else b[3])/2-zz)
            k=min(range(4),key=fr)
            if fr(k)<fr(0)-2.5:
                b[4]+=k*math.pi/2
                if k%2: b[2],b[3]=b[3],b[2]
            if not solta(b) or b[2]<mw*.6 or b[3]<md*.6 or not livre(R_(b)): continue
            best=(0,b[0],b[1],b[4],b[2],b[3]); break
        # 2) senao, o lote mais perto, de frente para a rua
        if not best:
            for ii in rt.query(g.Point(x,zz).buffer(170)):
                ln=lines[ii]
                for t in np.arange(0,ln.length,5):
                    p=ln.interpolate(t);t2=min(ln.length,t+1);p2=ln.interpolate(t2);p1=ln.interpolate(t2-1);vx,vz=p2.x-p1.x,p2.y-p1.y;L=math.hypot(vx,vz)
                    if L<1e-6: continue
                    vx/=L;vz/=L
                    for sd in(1,-1):
                        off=lw[ii]+2.6+md/2; cx,cz=p.x-vz*sd*off,p.y+vx*sd*off; sc=math.hypot(cx-x,cz-zz)
                        if best and sc>=best[0]: continue
                        rc=rect(cx,cz,mw,md,math.atan2(-vx*sd,vz*sd)-math.pi/2)
                        if livre(rc): best=(sc,cx,cz,math.atan2(-vx*sd,vz*sd),mw,md)
        if best:
            _,cx,cz,fa,w,d=best; limpa(rect(cx,cz,w,d,fa-math.pi/2)); places.append([nome,tipo,round(cx,1),round(cz,1),round(fa,3),round(w,1),round(d,1)])
            if math.hypot(cx-x,cz-zz)>60: print('longe',nome,round(math.hypot(cx-x,cz-zz)))
            continue
        print('sem lote',nome)
    if tipo in('campo','cemiterio','praca','local'): places.append([nome,tipo,round(x,1),round(zz,1),0]); continue
    nota=lambda b:R_(b).distance(g.Point(x,zz))+.12*math.hypot(b[0]-x,b[1]-zz)
    c=[]
    for b in sorted([b for b in blds if b[5]<2 and math.hypot(b[0]-x,b[1]-zz)<300 and b[2]>3.9],key=nota)[:60]:
        if livre(R_(b)): c=[b]; break
    if not c: print('sem casa',nome); places.append([nome,'local',round(x,1),round(zz,1),0]); continue
    b=c[0]; LG.append((round(math.hypot(b[0]-x,b[1]-zz)),nome)); b[5]=2; places.append([nome,tipo,round(b[0],1),round(b[1],1),round(b[4],3),round(b[2],1),round(b[3],1)])
print('loja longe',sorted(LG)[-25:])
OC=unary_union([R_([q[2],q[3],q[5],q[6],q[4]]).buffer(1.5) for q in places if len(q)>5])
def area(nome,t,s):
    s=s.difference(OC).difference(unary_union([FX[i] for i in ft.query(s)]) if len(ft.query(s)) else g.Point(0,0)).difference(unary_union([R_(blds[i]) for i in STRtree([R_(b) for b in blds]).query(s)]) if t=='praca' else g.Point(0,0))
    for q in getattr(s,'geoms',[s]):
        q=q.buffer(-.8).buffer(.8,join_style='mitre') if q.geom_type=='Polygon' else q
        for r in getattr(q,'geoms',[q]):
            if r.geom_type!='Polygon' or r.area<60: continue
            c=r.representative_point(); places.append([nome,t,round(c.x,1),round(c.y,1),0]+[[round(v,1) for k in r.simplify(.4).exterior.coords[:-1] for v in k]])
for r in J('land_use'):
    s=geo(r); c=s.centroid; t={'pitch':'campo','stadium':'campo','cemetery':'cemiterio','park':'praca','plaza':'praca'}.get(r['class'])
    if t and zone.contains(c) and s.geom_type=='Polygon': area(nm(r) or {'campo':'Campo de futebol','cemiterio':'Cemitério','praca':'Praça'}[t],t,s)
# canteiros e calcadoes entre as duas pistas das avenidas
cx=[l for l in lines if abs(l.centroid.x)<1600 and abs(l.centroid.y)<900]; HT=STRtree([R_(b) for b in blds]); nc=0
for f in ops.polygonize(ops.unary_union(cx)):
    k=f.area*4/max(1,f.length)  # largura media
    if f.area<500 or k>52 or f.area>14000: continue
    oc=sum(R_(blds[i]).intersection(f).area for i in HT.query(f))
    if oc>.16*f.area: continue
    x0,z0,x1,z1=f.bounds; nc+=1
    for a in np.arange(x0,x1,42):
        for b in np.arange(z0,z1,42):
            q=f.intersection(g.box(a,b,a+42,b+42))
            if not q.is_empty: area('Calçadão','praca',q)
print('canteiros',nc)
towns=[]
for r in J('division'):
    p=g.Point(P(r['geometry']['coordinates'])); r['names']['primary']=nm(r).replace('Padrew','Padre')
    if r['subtype']=='locality' and zone.contains(p): towns.append([nm(r),r.get('class'),round(p.x),round(p.y),1 if muni.contains(p) else 0])
towns+=[['Queimada dos Birotas','hamlet',10995,2470,1],['Mutirão','bairro',840,350,1],['Centro','bairro',40,20,1],['Tancredo Neves','bairro',-760,-290,1],['Cacimba das Cabras','bairro',-1420,417,1]]
# sitios, assentamentos e povoados pelo cadastro oficial: o ponto e o miolo das casas
sem=lambda t:re.sub(r'[^a-z]','',unicodedata.normalize('NFD',re.sub(r'^(sitio|povoado|estrada|agrovila|assentamento) ','',t.lower())).encode('ascii','ignore').decode())
GS=C_.defaultdict(list)
for s,p in ADR:
    if re.match('SITIO|POVOADO|AGROVILA|ASSENTAMENTO',s): GS[re.sub(r' \d+$','',s)].append((p.x,p.y))
for s,v in sorted(GS.items(),key=lambda t:-len(t[1])):
    if len(v)<7: continue
    a=np.array(v); D=np.hypot(a[:,None,0]-a[None,:,0],a[:,None,1]-a[None,:,1]); i=int((D<350).sum(1).argmax()); x,z=a[i]; n=bonito(s)
    if any(sem(t[0])==sem(n) and math.hypot(t[2]-x,t[3]-z)<4500 or math.hypot(t[2]-x,t[3]-z)<230 for t in towns): continue
    towns.append([n,'sitio',round(x),round(z),1 if muni.contains(g.Point(x,z)) else 0])
for r in J('land'):
    if r.get('class')=='peak' and nm(r) and zone.contains(geo(r)): c=geo(r); towns.append([nm(r),'serra',round(c.x),round(c.y),1 if muni.contains(c) else 0])
# torres de energia e de telefonia
torres=[]; ap=J('infrastructure'); pt=[(round(geo(r).x),round(geo(r).y)) for r in ap if r['class']=='power_tower' and zone.contains(geo(r).centroid)]; tt=STRtree([g.Point(p) for p in pt])
for i,p in enumerate(pt): # cada torre se liga a duas vizinhas em sentidos opostos
    v=sorted([(math.dist(p,pt[j]),int(j)) for j in tt.query(g.Point(p),predicate='dwithin',distance=650) if j!=i]); lig=[]
    for d,j in v:
        if all((pt[j][0]-p[0])*(pt[k][0]-p[0])+(pt[j][1]-p[1])*(pt[k][1]-p[1])<-.6*d*math.dist(p,pt[k]) for k in lig): lig.append(j)
        if len(lig)==2: break
    torres.append([p[0],p[1]]+lig)
antenas=[[round(geo(r).x),round(geo(r).y)] for r in ap if r['class'] in('mobile_phone_tower','communication_tower') and zone.contains(geo(r).centroid)]
print('torres',len(torres),'antenas',len(antenas))
# ---------- locais ficticios da historia, em terreno livre ----------
for nome,tipo,x,zz,w,d in [('Chácara da Helena','sitio',-250,-1150,44,40),('Sede do Grupo Krause','fazenda',2500,-1050,110,90),('Pista de Pouso','pista',2900,-1500,34,520),('Depósito Krause','galpao',1950,560,60,46),('Pista de Arrancada','arrancada',-1700,-900,46,170)]:
    best=None
    for dx in range(-700,701,50):
        for dz in range(-700,701,50):
            X,Z_=x+dx,zz+dz; c=g.Point(X,Z_); i=rt.query_nearest(c)[0]; q=lines[i].interpolate(lines[i].project(c)); a0=math.atan2(q.y-Z_,q.x-X)
            for k in range(4 if w!=d else 1):
                fa=a0+k*math.pi/4; rc=rect(X,Z_,w,d,fa-math.pi/2); far=min(rc.distance(lines[j])-lw[j] for j in [rt.query_nearest(rc)[0]])
                if far<5: continue
                if any(math.hypot(p[2]-X,p[3]-Z_)<(max(w,d)+120)/2 for p in places): continue
                hs=[float(el(*rc.exterior.interpolate(t,normalized=True).coords[0])) for t in np.arange(0,1,.1)]
                sc=(max(hs)-min(hs))*14+far*(2 if tipo!='pista' else .5)+math.hypot(dx,dz)*.05
                if best is None or sc<best[0]: best=(sc,X,Z_,fa,sum(hs)/len(hs),rc)
    _,X,Z_,fa,h,rc=best; bb_=rc.buffer(66)
    for j in range(Hh):
        if abs(gz[j]-Z_)>400: continue
        for i in range(W):
            if abs(gx[i]-X)<=400 and bb_.contains(g.Point(gx[i],gz[j])): E[j,i]=h
    blds=[b for b in blds if not rc.buffer(4).intersects(R_(b))]
    places.append([nome,tipo,round(X,1),round(Z_,1),round(fa,3),w,d]); print(places[-1],best[0])
# ---------- cor do chao (60 m) e mata (30 m) por satelite ----------
blk=lambda a,n:a[:a.shape[0]//n*n,:a.shape[1]//n*n].reshape(a.shape[0]//n,n,a.shape[1]//n,n).mean((1,3))
cor_=np.dstack([blk(sb['12'+b],6) for b in('B04','B03','B02')])/1e4; cor_=cor_[:Hh,:W] # celula centrada no vertice do relevo
cor_=np.pad(cor_,((0,Hh-cor_.shape[0]),(0,W-cor_.shape[1]),(0,0)),'edge'); fl=np.sqrt(cor_.reshape(-1,3)); rng=np.random.default_rng(3); ce=fl[rng.choice(len(fl),64,False)]
for _ in range(25):
    k=np.concatenate([((p[:,None]-ce[None])**2).sum(2).argmin(1) for p in np.array_split(fl,40)]); ce=np.array([fl[k==i].mean(0) if (k==i).any() else ce[i] for i in range(64)])
o_=np.argsort(ce.sum(1)); inv=np.argsort(o_); ce=ce[o_]; k=inv[k]
nv_=lambda m:(sb[m+'B08']-sb[m+'B04'])/(sb[m+'B08']+sb[m+'B04']); v_=blk(nv_('12'),3); v7=blk(nv_('07'),3); mt=(v_>.23).astype(int)+(v_>.31)+(v_>.42); mt=np.maximum(mt,(v7>.74).astype(int)); mh,mw_=mt.shape; mt=np.pad(mt.ravel(),(0,-mt.size%4)); mp=(mt[::4]|mt[1::4]<<2|mt[2::4]<<4|mt[3::4]<<6).astype(np.uint8)
print('mata',np.bincount(mt)/len(mt))
n_=len(blds); blds=[b for b in blds if b[5]>1 or solta(b)]; blds=separa(blds); print('ultima conferencia: tiradas',n_-len(blds))
# ---------- foto de satelite do chao (20 m), sem os telhados ----------
fo=np.dstack([blk(sb['12'+b],2) for b in('B04','B03','B02')])/1e4; cv=blk((PR>70).astype(float),10); cv=cv[:fo.shape[0],:fo.shape[1]]; pe=np.clip(1-cv*4,.002,1)
gf=lambda a:ndimage.gaussian_filter(a,2.2); den=gf(pe); vi=np.dstack([gf(fo[...,k]*pe)/den for k in range(3)]); fo=fo*pe[...,None]+vi*(1-pe[...,None])
md=fo.reshape(-1,3).mean(0); L_=md.sum(); l=fo.sum(2)/L_; gg=np.clip(l**.75,.5,1.75); al=np.array([.375,.262,.142]); ft_=al*gg[...,None]*np.clip((fo/md/l[...,None])**2.2,.5,1.7); ft_=np.clip(ft_,0,1); ka=np.clip(gf(cv)*4,0,.85)[...,None]; ft_=ft_*(1-ka)+al*ka*np.clip(ft_.sum(2,keepdims=True)/al.sum(),.8,1.15) # na cidade, telhado e rua se misturam ao chao: fica o tom da terra
ft_=np.where(ft_<.0031308,ft_*12.92,1.055*ft_**(1/2.4)-.055); import io; o_=io.BytesIO(); Image.fromarray((ft_*255+.5).astype(np.uint8)).save(o_,'JPEG',quality=82); FOTO=dict(x=SX,z=SZ,c=20,w=fo.shape[1],h=fo.shape[0],b=b64(o_.getvalue())); print('foto',fo.shape,len(o_.getvalue()))
# ---------- saida ----------
q=np.round((E-200)*10).astype(int); out=bytearray()
for row in q:
    p=0
    for v in row:
        d=int(v)-p; p=int(v)
        if -127<=d<=127: out+=struct.pack('b',d)
        else: out+=struct.pack('<bh',-128,int(v))

bb=bytearray()
HM=[];CO=[]
for b in blds: # altura medida e cor do telhado de cada construcao
    x,zz,w,d=b[:4]; n=max(1,int(min(w,d)/4)); i,j=int((x-SX)/2),int((zz-SZ)/2); s=(slice(max(0,j-n),j+n+1),slice(max(0,i-n),i+n+1)); m=PR[s]>90
    HM.append(float(np.percentile(AT[s][m],75))/10 if m.any() else 0); i,j=int((x-SX)/10),int((zz-SZ)/10); CO.append([sb['12'+k][j,i] for k in('B02','B03','B04','B11')])
CO=np.array(CO); cz=CO[:,0]/CO[:,2]; br=CO[:,0]; ur=np.array([b[5]>0 for b in blds]); ar_=np.array([b[2]*b[3] for b in blds]); q_=[np.percentile(v[ur],[10,50,75,85,95]).round(3).tolist() for v in(cz,br)]; print('cor dos telhados',q_)
TE=np.where(ur&(cz>q_[0][2])&(br>q_[1][1]),2,np.where(cz<q_[0][1],1,3)) # 1 telha de barro viva, 2 laje ou telha clara, 3 barro velho
def beiral(h,f):
    if not h: return 0
    if f and h>=5.9: return round((3*(3 if h>=8.6 else 2)+.2)*10)
    return round(max(2.6,min(3.9 if f else 3.2,h*.7))*10)
AF=[beiral(h,b[5]) for h,b in zip(HM,blds)]; print('alturas: medidas %.2f'%np.mean(np.array(HM)>0),'dois pisos',sum(a>50 for a in AF),'tres',sum(a>80 for a in AF),'lajes',int((TE==2).sum()))
for (x,zz,w,d,fa,f),a,t in zip(blds,AF,TE): bb+=struct.pack('<iiHHhBBB',round(x*10),round(zz*10),int(w*20),int(d*20),round(((fa+math.pi)%(2*math.pi)-math.pi)*10000),f,a,int(t))
eb=bytearray();
for a,b,c,nn,pts,w in edges:
    eb+=struct.pack('<HHBBHH',a,b,c,round(w*10),nn,len(pts)); px_,pz_=round(pts[0][0]*5),round(pts[0][1]*5); eb+=struct.pack('<ii',px_,pz_)
    for q in pts[1:]:
        X,Zz=round(q[0]*5),round(q[1]*5)
        dx,dz=X-px_,Zz-pz_
        if abs(dx)>32000 or abs(dz)>32000: raise SystemExit('delta grande')
        eb+=struct.pack('<hh',dx,dz); px_,pz_=X,Zz
bd=[round(v) for c in muni.simplify(20).exterior.coords for v in c]
D=dict(relevo=dict(x=BX,z=BZ,w=W,h=Hh,c=C,b=b64(out)),casas=b64(bb),nCasas=len(blds),vias=b64(eb),nVias=len(edges),nNos=len(nl),nomes=names,lugares=places,povoados=towns,acudes=ponds,riachos=streams,limite=bd,torres=torres,antenas=antenas,chao=dict(p=[[round(float(v*v),4) for v in c] for c in ce],i=b64(k.astype(np.uint8).tobytes())),foto=FOTO,mata=dict(x=-11070,z=-20670,c=30,w=mw_,h=mh,b=b64(mp.tobytes())))
open(sys.argv[2],'w',encoding='utf8').write('// Gerado por ferramentas/gerar_mapa.py. Dados: Overture Maps / © colaboradores do OpenStreetMap (ODbL), endereços OpenAddresses, relevo AWS Terrain Tiles, contém dados Copernicus Sentinel de 2026 modificados, alturas Google Open Buildings 2.5D (CC BY 4.0).\nwindow.MAPA='+json.dumps(D,ensure_ascii=False,separators=(',',':'))+';\n')
print('casas',len(blds),'vias',len(edges),'nos',len(nl),'povoados',len(towns),'lugares',len(places),'acudes',len(ponds),'riachos',len(streams),'relevo',E.min(),E.max(),el(0,0))
print([(t[0],t[2],t[3]) for t in towns]); print([(p[0],float(p[2]),float(p[3])) for p in places if p[1] in('escola','campo','cemiterio','praca','oficina','armas','bar')])

"""Gera jogo/data/sentidos.js: quais ruas do mapa são de mão única e para que lado (rotatórias, trevos e pistas duplas).
Uso, depois de gerar_mapa.py: python3 sentidos.py <pasta com osm/segment.json> ../data/mapa.js ../data/sentidos.js
Cada número é (índice da via + 1); positivo = do início para o fim, negativo = do fim para o início."""
import json,math,sys,base64,struct
CX,CY=-37.6045,-9.1175; KX=111320*math.cos(math.radians(CY)); KY=110600
S=[]
for r in json.load(open(sys.argv[1]+'/osm/segment.json')):
    if r.get('subtype')!='road': continue
    h=0
    for a in r.get('access_restrictions') or []:
        w=a.get('when') or {}
        if a.get('access_type')=='denied' and w.get('heading') and not w.get('mode') and not w.get('vehicle') and not a.get('between'): h=1 if w['heading']=='backward' else -1
    c=[((x-CX)*KX,-(y-CY)*KY) for x,y in r['geometry']['coordinates']]
    S.append((h,c if h>=0 else c[::-1],min(p[0] for p in c)-9,max(p[0] for p in c)+9,min(p[1] for p in c)-9,max(p[1] for p in c)+9))
M=json.loads(open(sys.argv[2],encoding='utf8').read().split('window.MAPA=',1)[1].rstrip().rstrip(';'))
d=base64.b64decode(M['vias']); p=0; out=[]
for i in range(M['nVias']):
    a,b,c,w,nn,n=struct.unpack_from('<HHBBHH',d,p); x,z=struct.unpack_from('<ii',d,p+10); p+=18; P=[(x/5,z/5)]
    for k in range(n-1): dx,dz=struct.unpack_from('<hh',d,p); p+=4; x+=dx; z+=dz; P.append((x/5,z/5))
    if c==4: continue
    L=[0]
    for q,r in zip(P,P[1:]): L.append(L[-1]+math.dist(q,r))
    v=0; T=max(3,min(9,int(L[-1]/12)))
    for t in range(T): # vota ao longo da via: que rua dos dados passa por aqui e em que sentido
        s=L[-1]*(t+.5)/T; k=max(j for j in range(n-1) if L[j]<=s); q,r=P[k],P[k+1]; l=math.dist(q,r) or 1; u=(s-L[k])/l; X,Z=q[0]+(r[0]-q[0])*u,q[1]+(r[1]-q[1])*u; ux,uz=(r[0]-q[0])/l,(r[1]-q[1])/l; m=(7.5,0)
        for h,C,x0,x1,z0,z1 in S:
            if not(x0<X<x1 and z0<Z<z1): continue
            for e,f in zip(C,C[1:]):
                g=math.dist(e,f) or 1; wx,wz=(f[0]-e[0])/g,(f[1]-e[1])/g; o=max(0,min(g,(X-e[0])*wx+(Z-e[1])*wz)); D=math.hypot(X-e[0]-wx*o,Z-e[1]-wz*o); co=wx*ux+wz*uz
                if abs(co)>.85 and D<m[0]: m=(D,h and (1 if co>0 else -1))
        v+=m[1]
    if abs(v)>T*.5: out.append((i+1)*(1 if v>0 else -1))
# o anel do trevo da BR com a rodovia estadual vem sem sentido nos dados; os oito acessos de mão única em volta mostram que gira no anti-horário
ANEL=[358,409,413,414,415,416,418,422]; assert all(abs(o) not in ANEL for o in out); out=sorted(out+ANEL,key=abs)
open(sys.argv[3],'w',encoding='utf8').write('// Gerado por ferramentas/sentidos.py: vias de mão única. Dados: Overture Maps / © colaboradores do OpenStreetMap (ODbL).\nwindow.MAPA.mao='+json.dumps(out,separators=(',',':'))+';\n')
print(len(out),'vias de mao unica')

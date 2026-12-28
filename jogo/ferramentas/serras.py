#!/usr/bin/env python3
"""Devolve às serras a altura que o alisamento do relevo tirou, e gera as serras de fora do mapa e os nomes.
Uso: python3 serras.py <pasta com osm/> ../data/mapa.js ../data/serras.js   (uma vez, depois de gerar_mapa.py)"""
import json,sys,os,io,math,struct,base64,re,urllib.request
import numpy as np
from PIL import Image
from scipy import ndimage
R=sys.argv[1]+'/osm/'; CX,CY=-37.6045,-9.1175; KX=111320*math.cos(math.radians(CY)); KY=110600
txt=open(sys.argv[2],encoding='utf8').read(); cab,corpo=txt.split('window.MAPA=',1); D=json.loads(corpo.rstrip().rstrip(';')); V=D['relevo']
if V.get('serras'): sys.exit('este mapa já passou por aqui')
BX,BZ,W,Hh,C=V['x'],V['z'],V['w'],V['h'],V['c']
b=base64.b64decode(V['b']); E=np.zeros((Hh,W)); p=0
for j in range(Hh):
    v=0
    for i in range(W):
        d=struct.unpack_from('b',b,p)[0]; p+=1
        if d==-128: v=struct.unpack_from('<h',b,p)[0]; p+=2
        else: v+=d
        E[j,i]=v/10
def mosaico(T,z):
    x0=min(k[0] for k in T);y0=min(k[1] for k in T);x1=max(k[0] for k in T);y1=max(k[1] for k in T); M=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256))
    for (a,c),t in T.items(): M[(c-y0)*256:(c-y0+1)*256,(a-x0)*256:(a-x0+1)*256]=t[...,0]*256+t[...,1]+t[...,2]/256-32768
    def f(M,gx,gz):
        n=2**z; lon=CX+gx/KX; lat=CY-gz/KY; px=((lon+180)/360*n-x0)*256-.5; py=((1-np.arcsinh(np.tan(np.radians(lat)))/math.pi)/2*n-y0)*256-.5
        return ndimage.map_coordinates(M,np.meshgrid(py,px,indexing='ij'),order=1,mode='nearest')
    return M,f
abre=lambda f:np.asarray(Image.open(f).convert('RGB')).astype(float)
M,am=mosaico({tuple(map(int,f[:-4].split('_'))):abre(R+'dem/'+f) for f in os.listdir(R+'dem')},12)
gx=BX+np.arange(W)*C; gz=BZ+np.arange(Hh)*C
fino=am(ndimage.gaussian_filter(M,.55),gx,gz)-200; liso=am(ndimage.gaussian_filter(M,1.7),gx,gz)-200
# perto de rua, casa, lugar e açude o chão fica como estava
oc=np.zeros((Hh,W),bool)
def marca(x,z):
    i=round((x-BX)/C); j=round((z-BZ)/C)
    if 0<=i<W and 0<=j<Hh: oc[j,i]=1
d=base64.b64decode(D['vias']); p=0
for _ in range(D['nVias']):
    a,c_,cl,w,nn,n=struct.unpack_from('<HHBBHH',d,p); x,z=struct.unpack_from('<ii',d,p+10); p+=18; u=(x/5,z/5); marca(*u)
    for k in range(n-1):
        dx,dz=struct.unpack_from('<hh',d,p); p+=4; x+=dx; z+=dz; q=(x/5,z/5); s=max(1,int(math.dist(u,q)/30))
        for t in range(1,s+1): marca(u[0]+(q[0]-u[0])*t/s,u[1]+(q[1]-u[1])*t/s)
        u=q
h=base64.b64decode(D['casas'])
for i in range(D['nCasas']): x,z=struct.unpack_from('<ii',h,i*17); marca(x/10,z/10)
for l in D['lugares']:
    marca(l[2],l[3])
    if l[1] in('pista','arrancada','fazenda','galpao'): i=round((l[2]-BX)/C);j=round((l[3]-BZ)/C); oc[max(0,j-8):j+9,max(0,i-8):i+9]=1
for a in D['acudes']:
    for k in range(2,len(a),2): marca(a[k],a[k+1])
dist=ndimage.distance_transform_edt(~oc)*C; t=np.clip((dist-75)/170,0,1); livre=t*t*(3-2*t); antes=E.copy(); E+=(fino-liso)*livre
# cumes com altitude medida no OpenStreetMap
XX,ZZ=np.meshgrid(gx,gz); proj=lambda c:((c[0]-CX)*KX,-(c[1]-CY)*KY); picos=[]
for r in json.load(open(R+'land.json')):
    if r.get('class')=='peak': picos.append([(r.get('names') or {}).get('primary'),*proj(r['geometry']['coordinates']),r.get('elevation')])
def topo(G,x,z,r,gx,gz):
    i0,i1=np.searchsorted(gx,[x-r,x+r]); j0,j1=np.searchsorted(gz,[z-r,z+r]); s=G[j0:j1,i0:i1]
    if not s.size: return None
    j,i=np.unravel_index(s.argmax(),s.shape); return i+i0,j+j0,s.max(),s.max()-s.min()
def ergue(G,gx,gz,alt,x,z,larg,livre=1):
    q=topo(G,x,z,520,gx,gz)
    if q is None: return
    i,j,m,_=q; f=min(60,alt-200-m)
    if f>0: X,Z=np.meshgrid(gx,gz); G+=f*np.exp(-((X-gx[i])**2+(Z-gz[j])**2)/(2*larg**2))*livre
no=lambda x,z:BX+600<x<BX+(W-1)*C-600 and BZ+600<z<BZ+(Hh-1)*C-600
for n,x,z,alt in picos:
    if alt and no(x,z): ergue(E,gx,gz,alt,x,z,150,np.clip(dist/150,0,1))
print('relevo: subiu até %.0f m, desceu até %.0f m; máximo %.0f -> %.0f'%((E-antes).max(),(E-antes).min(),antes.max()+200,E.max()+200))
q=np.round(E*10).astype(int); out=bytearray()
for row in q:
    p=0
    for v in row:
        d=int(v)-p; p=int(v); out+=struct.pack('b',d) if -127<=d<=127 else struct.pack('<bh',-128,int(v))
V['b']=base64.b64encode(out).decode(); V['serras']=1
open(sys.argv[2],'w',encoding='utf8').write(cab+'window.MAPA='+json.dumps(D,ensure_ascii=False,separators=(',',':'))+';\n')
# ---------- serras de fora: 26 km em volta ----------
Z=10; n=2**Z; F=26000; c=400; w=int((W*C+2*F)//c)+1; hh=int((Hh*C+2*F)//c)+1; ox,oz=BX-F,BZ-F; ax=ox+np.arange(w)*c; az=oz+np.arange(hh)*c
tx=lambda lon:int((lon+180)/360*n); ty=lambda lat:int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n); T={}
for a in range(tx(CX+ax[0]/KX),tx(CX+ax[-1]/KX)+1):
    for e in range(ty(CY-az[0]/KY),ty(CY-az[-1]/KY)+1): T[a,e]=abre(io.BytesIO(urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{a}/{e}.png',timeout=60).read()))
M2,am2=mosaico(T,Z); G=am2(ndimage.maximum_filter(M2,3)*.5+M2*.5,ax,az)-200
for nm,x,z,alt in picos:
    if alt and not no(x,z): ergue(G,ax,az,alt,x,z,420)
# ---------- nomes ----------
NOMES=[(a,x,z) for a,x,z,_ in picos if a]+[('Serra do Exu',8279,-17441),('Serra do Rodrigo',10588,-18925),('Serra do Caldeirão',11956,-18901),('Serra do Pedrão',11254,-20000),('Serra Verde',-6659,1475),('Serra Saco dos Mirandas',-8174,1547),("Serra Olho d'Água dos Barbosas",-6509,1118),('Serra do Topete',-4865,914),('Serrinha',1497,-15776),('Serra de Dona Josefa',-1980,-13659),('Morro Vermelho',-9540,-12117),('Serrote do Piauí',-7193,9686),('Serrote da Onça',18325,-1033),('Serrote Vermelho',13920,-3088),('Serrote do Gato',-3200,-5929),('Serrote do Mel',12979,-1217),('Serrote das Lages',-10700,8369),('Serrote Preto',-7614,3713),('Serra da Onça',-14146,237)]
S=[]
for nome,x,z in NOMES:
    d_=no(x,z) or BX<x<BX+(W-1)*C and BZ<z<BZ+(Hh-1)*C; q=topo(E if d_ else G,x,z,700,gx if d_ else ax,gz if d_ else az); i,j,m,pr=q; X,Zz=(gx if d_ else ax)[i],(gz if d_ else az)[j]
    if pr<22 or any(math.dist((X,Zz),k[1:3])<450 for k in S): print('fora:',nome,round(pr)); continue
    S.append([nome,round(X),round(Zz),round(m+200),1 if d_ else 0]); print(*S[-1],'desnível',round(pr))
json.dump({'x':ox,'z':oz,'w':w,'h':hh,'c':c,'b':base64.b64encode(np.round(np.clip(G,-200,3000)*10).astype('<i2').tobytes()).decode(),'nomes':S},o:=io.StringIO(),ensure_ascii=False,separators=(',',':'))
open(sys.argv[3],'w',encoding='utf8').write("// Gerado por ferramentas/serras.py: relevo em volta do mapa (AWS Terrain Tiles) e serras (© colaboradores do OpenStreetMap, ODbL; cadastro de endereços).\nwindow.SERRAS="+o.getvalue()+';\n'); print(w,hh,G.max()+200)

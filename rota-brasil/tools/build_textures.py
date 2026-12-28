"""Texturas PBR procedurais (albedo + normal/rugosidade/altura), HDRIs do ceu, folhagens e sprites."""
import numpy as np, sys, math, os
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi
O=sys.argv[1]; S=1024; R=np.random.default_rng(3); os.makedirs(O,exist_ok=True)
f=np.fft.fftfreq(S)*S; FR=np.hypot(*np.meshgrid(f,f))
def noise(lo,hi,p=1.0,seed=None):
    r=R if seed is None else np.random.default_rng(seed); F=np.fft.fft2(r.normal(size=(S,S))); m=np.where((FR>=lo)&(FR<=hi),1/np.maximum(FR,1)**p,0); a=np.fft.ifft2(F*m).real; return (a-a.mean())/a.std()
def n01(a,k=2.2): return np.clip(a/(2*k)+.5,0,1)
def blur(a,s): return ndi.gaussian_filter(a,s,mode='wrap')
def nrm(h,st): 
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*st; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*st; l=1/np.sqrt(dx*dx+dy*dy+1); return -dx*l*.5+.5,-dy*l*.5+.5
def mix(a,b,t): return np.asarray(a,float)*(1-t[...,None])+np.asarray(b,float)*t[...,None]
def pack(alb,h,rough,st):
    nx,ny=nrm(h,st); hh=(h-h.min())/(h.max()-h.min()+1e-9)
    return np.clip(alb,0,255).astype('u1'),(np.clip(np.dstack([nx,ny,rough,hh]),0,1)*255).astype('u1')
def blades(n,cols,ln,wd,bg):
    im=Image.new('RGB',(S,S),bg); hm=Image.new('L',(S,S),0); d=ImageDraw.Draw(im); e=ImageDraw.Draw(hm)
    for i in range(n):
        t=i/n; x,y=R.integers(0,S,2); a=R.uniform(0,6.283); l=R.uniform(.5,1)*ln; c=cols[R.integers(len(cols))]; k=.5+.6*t+R.uniform(-.1,.1); c=tuple(int(min(255,v*k)) for v in c); x2,y2=x+math.cos(a)*l,y+math.sin(a)*l; w=int(R.integers(1,wd+1)); g=int(40+200*t)
        for ox in ((0,-S) if max(x,x2)>S else (0,S) if min(x,x2)<0 else (0,)):
            for oy in ((0,-S) if max(y,y2)>S else (0,S) if min(y,y2)<0 else (0,)):
                q=[(x+ox,y+oy),(x2+ox,y2+oy)]; d.line(q,fill=c,width=w); e.line(q,fill=g,width=w)
    return np.asarray(im).astype(float),np.asarray(hm)/255.
big=noise(1,8,1.2); med=noise(4,60,1.); fine=noise(40,400,.5); 
def voronoi(n,seed):
    r=np.random.default_rng(seed); p=r.uniform(0,S,(n,2)); q=np.vstack([p+[a*S,b*S] for a in(-1,0,1) for b in(-1,0,1)]); from scipy.spatial import cKDTree
    g=np.stack(np.meshgrid(np.arange(S),np.arange(S)),-1).reshape(-1,2); d,i=cKDTree(q).query(g,k=2,workers=4); return d[:,0].reshape(S,S),(d[:,1]-d[:,0]).reshape(S,S),(i[:,0]%n).reshape(S,S)
L=[]
a,h=blades(26000,[(70,104,34),(92,122,44),(54,88,30),(120,134,62)],34,2,(38,44,20)); a*= (1+.10*big)[...,None]; L.append(pack(a,blur(h,.7),.86-.12*h,3.))
a,h=blades(26000,[(168,146,88),(186,164,104),(140,122,66),(120,118,60)],38,2,(92,70,42)); a*=(1+.12*big)[...,None]; L.append(pack(a,blur(h,.7),.92-.08*h,3.))
d1,e1,i1=voronoi(900,5); rr=np.random.default_rng(1).uniform(0,1,900)[i1]
t=n01(.6*med+.4*fine); peb=(rr>.72)*np.clip(e1/7,0,1); a=mix((118,58,32),(170,96,58),t); a=mix(a,(150,112,86),peb*.7)*(1+.08*big)[...,None]; L.append(pack(a,.5*t+.5*peb,.93-.1*peb,6.))
wv=np.sin((np.mgrid[0:S,0:S][0]*24*2*np.pi/S)+1.6*noise(1,6,1.5)); t=n01(.5*fine+.3*med); a=mix((196,172,128),(226,206,164),t)*(1+.05*wv)[...,None]; L.append(pack(a,.35*(wv*.5+.5)+.12*t,.9-.05*t,7.))
d2,e2,i2=voronoi(60,9); cr=np.clip(e2/10,0,1); t=n01(noise(3,300,1.1)); a=mix((92,84,76),(156,146,132),t)*(.55+.45*cr)[...,None]; a=mix(a,(86,98,58),np.clip(noise(3,40,1.2)-.7,0,1)*.7); L.append(pack(a,.6*t+.4*cr,.8+.12*t,9.))
a,h=blades(9000,[(96,62,34),(122,82,44),(72,50,28),(58,74,30),(140,104,58)],26,9,(40,28,18)); L.append(pack(a,blur(h,1),.9-.15*h,3.5))
rows=.5+.5*np.sin(np.mgrid[0:S,0:S][1]*16*2*np.pi/S+.25*noise(1,8,1.4)); t=n01(med); a=mix((92,50,30),(140,82,52),.5*rows+.5*t); b,hb=blades(14000,[(74,120,40),(98,146,54)],22,3,(0,0,0)); k=np.clip((rows-.55)*4,0,1)*(hb>.05); a=mix(a,b,k*.92); a=np.where(k[...,None]>.5,b,a); L.append(pack(a,.5*rows+.5*hb*k+.1*t,.9-.1*k,5.))
t=n01(.5*fine+.6*med); peb=np.clip(e1/6,0,1); a=mix((104,100,94),(150,146,138),t)*(.6+.4*peb)[...,None]; L.append(pack(a,peb*.7+.3*t,.88+0*t,7.))
for k,nm in((0,'terrain_albedo'),(1,'terrain_nrh')):
    g=np.vstack([np.hstack([L[r*4+c][k] for c in range(4)]) for r in range(2)]); Image.fromarray(g).save(f'{O}/{nm}.png')
# --- asfalto
d3,e3,i3=voronoi(26000,2); g3=np.random.default_rng(4).uniform(0,1,26000)[i3]; st=np.clip(e3/3,0,1); a=mix((44,44,46),(98,96,94),st*g3)*(1+.07*big+.04*med)[...,None]
ck=np.clip(1-np.abs(noise(2,40,1.3))*40,0,1)*(noise(1,5,1)>.9); a=mix(a,(22,22,24),blur(ck,.7)); h=st*(.5+.5*g3)-.8*ck
alb,x=pack(a,h,.86-.16*st*g3,2.5); Image.fromarray(alb).save(f'{O}/asphalt_albedo.png'); Image.fromarray(x).save(f'{O}/asphalt_nrh.png')
# --- fachada: reboco, tijolo, telha, metal, concreto -> 2x3... tiles 512
def half(z): return np.asarray(Image.fromarray(z).resize((512,512),Image.LANCZOS))
yy,xx=np.mgrid[0:S,0:S]
W=[]; t=n01(.6*fine+.6*med); W.append(pack(mix((206,202,194),(236,233,226),t)*(1-.06*np.clip(big,0,3))[...,None],t,.9+0*t,2.))
by=yy//64; bx=(xx+(by%2)*64)//128; my=np.minimum(yy%64,63-yy%64); mx=np.minimum((xx+(by%2)*64)%128,127-(xx+(by%2)*64)%128); m=np.clip((np.minimum(my,mx)-3)/4,0,1); rb=np.random.default_rng(6).uniform(0,1,(16,9))[by,bx%8]; a=mix((168,160,150),(176,84,52),m); a*=((.8+.35*rb)*(1+.06*fine))[...,None]; W.append(pack(a,m+.1*t,.92-.05*m,6.))
c=np.abs(np.sin(xx*8*np.pi/S)); r=(yy%128)/128; a=mix((132,62,36),(196,104,66),c*.6+.4*t)*(.62+.38*r)[...,None]*(1+.07*big)[...,None]; W.append(pack(a,c*.8+r*.5,.85+0*c,5.))
c=.5+.5*np.sin(xx*16*2*np.pi/S); a=mix((186,192,196),(214,218,220),t); a=mix(a,(134,84,52),np.clip(noise(2,60,1.3)-1.3,0,1)); W.append(pack(a,c,.42+.15*t,7.))
j=np.minimum(np.minimum(yy%512,511-yy%512),np.minimum(xx%512,511-xx%512)); m=np.clip((j-3)/3,0,1); a=mix((142,140,134),(178,175,168),t)*(.6+.4*m)[...,None]*(1+.06*big)[...,None]; W.append(pack(a,.2*t+m,.88+0*t,3.))
wd=n01(ndi.gaussian_filter1d(noise(8,300,.6),14,axis=0,mode='wrap')*3); pl=np.clip((np.minimum(xx%128,127-xx%128)-2)/3,0,1); a=mix((96,62,36),(152,104,64),wd)*(.5+.5*pl)[...,None]; W.append(pack(a,.4*wd+pl,.75+.1*wd,4.))
for k,nm in((0,'wall_albedo'),(1,'wall_nrh')):
    Image.fromarray(np.vstack([np.hstack([half(W[r*3+c][k]) for c in range(3)]) for r in range(2)])).save(f'{O}/{nm}.png')
# --- agua: normal + espuma
h=noise(3,120,1.5); nx,ny=nrm(h,1.9); Image.fromarray((np.dstack([nx,ny,np.sqrt(np.clip(1-(nx*2-1)**2-(ny*2-1)**2,0,1))*.5+.5])*255).astype('u1')).resize((512,512),Image.LANCZOS).save(f'{O}/water_normal.png')
d4,e4,_=voronoi(170,8); fo=np.clip(1-e4/16,0,1)**1.5*n01(med); Image.fromarray((np.clip(np.dstack([fo,n01(big),n01(noise(2,200,1.2))]),0,1)*255).astype('u1')).resize((512,512),Image.LANCZOS).save(f'{O}/foam_noise.png')
# --- folhagem 2x2 (larga, pinha/araucaria, palma, capim) com alfa
def leafcard(kind):
    Z=1024; im=Image.new('RGBA',(Z,Z),(0,0,0,0)); d=ImageDraw.Draw(im); r=np.random.default_rng(kind+20)
    def leaf(x,y,a,l,w,c):
        ca,sa=math.cos(a),math.sin(a); p=[(0,0),(.25,.42),(.55,.5),(.82,.28),(1,0),(.82,-.28),(.55,-.5),(.25,-.42)]; q=[(x+ca*u*l-sa*v*w,y+sa*u*l+ca*v*w) for u,v in p]; d.polygon(q,fill=c+(255,)); d.line([q[0],q[4]],fill=tuple(min(255,int(v*1.25)) for v in c)+(255,),width=3)
    if kind==0:
        for i in range(330):
            t=i/330; rad=430*math.sqrt(r.uniform(0,1))*(1-.12*t); an=r.uniform(0,6.283); x,y=512+rad*math.cos(an),512+rad*math.sin(an); k=.5+.6*t; leaf(x,y,an+r.uniform(-1.1,1.1),r.uniform(60,105),r.uniform(30,48),tuple(int(v*k) for v in ((78,116,44),(96,134,52),(62,98,38))[r.integers(3)]))
    if kind==1:
        for i in range(26):
            an=i/26*6.283+r.uniform(-.1,.1); 
            for s in np.linspace(.12,1,26):
                x,y=512+450*s*math.cos(an),512+450*s*math.sin(an)
                for sg in(-1,1): leaf(x,y,an+sg*.75,60*(1.1-s*.5),12,tuple(int(v*(.65+.5*s)) for v in (44,84,46)))
    if kind==2:
        d.line([(512,1020),(512,20)],fill=(120,120,60,255),width=14)
        for i in range(52):
            t=i/52; y=1000-960*t; l=430*math.sin(math.pi*min(1,.18+t*.86))**.7+40
            for sg in(-1,1): leaf(512,y,-math.pi/2+sg*(1.15-.5*t),l,30,tuple(int(v*(.7+.4*t)) for v in (88,128,52)))
    if kind==3:
        for i in range(70):
            x=r.uniform(330,690); an=-math.pi/2+(x-512)/420+r.uniform(-.25,.25); l=r.uniform(500,960); k=.55+.5*i/70; c=tuple(int(v*k) for v in ((112,134,58),(140,146,74),(92,118,46))[r.integers(3)]); w=15; x2,y2=x+math.cos(an)*l*.6,1023+math.sin(an)*l*.6; x3,y3=x2+math.cos(an*1+ (x-512)/500)*l*.4,y2+math.sin(an)*l*.36; d.polygon([(x-w,1023),(x+w,1023),(x2+w*.6,y2),(x3,y3),(x2-w*.6,y2)],fill=c+(255,))
    a=np.asarray(im).astype(float); al=a[...,3]>128; rgb=a[...,:3]; bg=rgb[al].mean(0); 
    idx=ndi.distance_transform_edt(~al,return_distances=False,return_indices=True); rgb=rgb[idx[0],idx[1]]; return np.dstack([rgb,a[...,3]]).astype('u1')
Q=[leafcard(i) for i in range(4)]; Image.fromarray(np.vstack([np.hstack(Q[:2]),np.hstack(Q[2:])])).resize((1024,1024),Image.LANCZOS).save(f'{O}/foliage.png')
# --- particulas: fumaca, gota, brilho, folha
z=256; y,x=np.mgrid[0:z,0:z]/z*2-1; r_=np.hypot(x,y); sm=np.asarray(Image.fromarray((n01(noise(2,60,1.3))*255).astype('u1')).resize((z,z)))/255.
al=np.clip(1-r_,0,1)**1.4*np.clip(sm*1.7-.2,0,1); Image.fromarray((np.dstack([np.ones((z,z,3)),al])*255).astype('u1')).save(f'{O}/smoke.png')
al=np.clip(1-r_,0,1)**2.6; Image.fromarray((np.dstack([np.ones((z,z,3)),al])*255).astype('u1')).save(f'{O}/glow.png')
al=np.clip(1-np.abs(x)*6,0,1)*np.clip(1-np.abs(y),0,1); Image.fromarray((np.dstack([np.ones((z,z,3)),al])*255).astype('u1')).resize((64,64)).save(f'{O}/drop.png')
# --- HDRIs do ceu (espalhamento Rayleigh/Mie + nuvens), equiretangular 2048x1024 -> RGBE .hdr
def hdr(path,img):
    m=img.max(2); e=np.ceil(np.log2(np.maximum(m,1e-9))); s=np.where(m>1e-9,256/2.0**e,0); o=np.dstack([np.clip(img*s[...,None],0,255),np.where(m>1e-9,e+128,0)]).astype('u1')
    with open(path,'wb') as F: F.write(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y %d +X %d\n'%img.shape[:2]); F.write(o.tobytes())
HW,HH=2048,1024; v,u=np.mgrid[0:HH,0:HW]; th=(v+.5)/HH*np.pi; ph=(u+.5)/HW*2*np.pi; dy=np.cos(th); dx=np.sin(th)*np.sin(ph); dz=np.sin(th)*np.cos(ph)
from numpy.random import default_rng
def cloudfield(seed,cover,scale):
    big_=np.tile(sum(noise(2*2**o,4*2**o,.4,seed+o)*.55**o for o in range(7)),(2,2)); h=np.maximum(dy,.02); k=S/scale; X=(dx/(h+.12)*k+S*.7)%S; Z=(dz/(h+.12)*k+S*.6)%S; F=lambda ox,oz:ndi.map_coordinates(big_[:S,:S],[(Z+oz)%S,(X+ox)%S],order=1,mode='wrap')
    return F,np.clip((F(0,0)-cover)*.9,0,1)*np.clip(dy*7,0,1)
bR=np.array([5.8,13.5,33.1])*1e-6*8000; bM=21e-6*1200
for nm,el,cov,exp in(('dawn',4,.45,1.),('noon',58,.7,1.),('sunset',2.5,.25,1.),('storm',45,-1.6,.45)):
    e=math.radians(el); sd=np.array([0,math.sin(e),-math.cos(e)]); mu=dy*sd[1]+dz*sd[2]; h=np.maximum(dy,0); am=1/(h+.15*(np.degrees(np.arcsin(np.clip(h,0,1)))+3.9)**-1.25); ams=1/(sd[1]+.15*(el+3.9)**-1.25)
    pR=.0597*(1+mu*mu); g=.78; pM=.0796*(1-g*g)/(1+g*g-2*g*mu)**1.5; tau=bR[None,None]*am[...,None]+bM*am[...,None]*1.1; suncol=np.exp(-(bR+bM*1.1)*ams*.9); sky=(pR[...,None]*bR+pM[...,None]*bM)/(bR+bM*1.1)*(1-np.exp(-tau))*(suncol*.75+.25*np.exp(-bR*ams*.3))*26
    F,cl=cloudfield(40,cov,2.2 if nm!='storm' else 1.6); lit=np.clip(.5+.9*(F(0,0)-F(0,-22 if el<20 else -9)),.12,1.3); lc=suncol*(4.6 if el>20 else 5.5); sh=np.array([.42,.5,.62])*(1. if el>20 else .4); c=lc*lit[...,None]*.8+sh*(1.1-.5*cl[...,None]); c+=lc*np.clip(mu,0,1)[...,None]**24*(1-cl[...,None])*3
    if nm=='storm': c=np.array([.34,.38,.44])*(.55+.9*lit[...,None]); 
    fade=np.exp(-am*.035)[...,None]; c=c*fade+sky*(1-fade); img=sky*(1-cl[...,None])+c*cl[...,None]
    gr=np.array([.16,.15,.11])*(sky[HH//2-4].mean()+.3); img=np.where((dy<0)[...,None],img[HH//2-3][None]*(1+dy[...,None]*4).clip(.0,1)+gr*(1-(1+dy[...,None]*4).clip(0,1)),img)*exp
    hdr(f'{O}/../sky/{nm}.hdr',img.astype(np.float32))
    p=np.clip(img/(1+img),0,1)**(1/2.2); Image.fromarray((p*255).astype('u1')).resize((1024,512)).save(f'{sys.argv[2]}/sky_{nm}.jpg')

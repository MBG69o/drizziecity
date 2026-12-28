"""Texturas do painel do caminhao: mostradores, luzes-espia, couro e madeira. uso: build_dash.py <assets/textures> <fonte.ttf>"""
import sys,math,numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
from scipy import ndimage as ndi
O,F=sys.argv[1:3]; W,H=1220,500; K=2
im=Image.new('RGB',(W*K,H*K),(7,8,10)); d=ImageDraw.Draw(im); fo=lambda s:ImageFont.truetype(F,int(s*K))
WHT=(232,238,244); DIM=(120,130,142); RED=(255,46,26); GRN=(40,190,90)
def P(c,r,f,a0=210,sw=240): a=math.radians(a0-sw*f); return ((c[0]+r*math.cos(a))*K,(c[1]-r*math.sin(a))*K)
def tx(p,s,z,c): d.text((p[0],p[1]),s,font=fo(z),fill=c,anchor='mm')
def arc(c,r,f0,f1,col,w,a0=210,sw=240): d.arc([(c[0]-r)*K,(c[1]-r)*K,(c[0]+r)*K,(c[1]+r)*K],-(a0-sw*f0),-(a0-sw*f1),fill=col,width=int(w*K))
def dial(c,n,step,sub,unit,red=None,grn=None):
    d.ellipse([(c[0]-238)*K,(c[1]-238)*K,(c[0]+238)*K,(c[1]+238)*K],fill=(16,18,21)); d.ellipse([(c[0]-228)*K,(c[1]-228)*K,(c[0]+228)*K,(c[1]+228)*K],fill=(9,10,12))
    if grn: arc(c,222,*grn,GRN,9)
    if red: arc(c,222,*red,RED,9)
    for i in range(n*sub+1):
        f=i/(n*sub); big=i%sub==0; col=RED if red and f>=red[0]-1e-6 else WHT; d.line([P(c,218,f),P(c,188 if big else 203,f)],fill=col,width=int((6 if big else 2.4)*K))
        if big: tx(P(c,158,f),str(int(i/sub*step)),39,col)
    tx((c[0]*K,(c[1]-78)*K),unit,25,DIM)
def inset(c,l,r,name,redlow):
    q=(c[0],c[1]+158); arc(q,66,0,1,DIM,3,180,180); arc(q,66,*redlow,RED,7,180,180)
    for i in range(5): d.line([P(q,66,i/4,180,180),P(q,52,i/4,180,180)],fill=WHT,width=int(3.5*K))
    tx(((q[0]-88)*K,(q[1]-4)*K),l,24,WHT); tx(((q[0]+88)*K,(q[1]-4)*K),r,24,WHT); tx((q[0]*K,(q[1]+30)*K),name,19,DIM)
A,B=(256,250),(964,250); dial(A,7,20,4,'km/h',(110/140,1)); dial(B,6,5,5,'rpm x100',(23/30,1),(10/30,17/30)); inset(A,'E','F','DIESEL',(0,.16)); inset(B,'0','12','AR bar',(0,.4))
d.rounded_rectangle([516*K,284*K,704*K,446*K],10*K,fill=(13,24,31),outline=(44,52,60),width=2*K)
im.resize((W,H),Image.LANCZOS).save(O+'/cluster.png')
# luzes-espia (2 linhas x 4), caixa x 500-720, y 149-273
ic=Image.new('L',(W*K,H*K),0); d=ImageDraw.Draw(ic); c=lambda i:((527+55*(i%4))*K,(180+62*(i//4))*K); L=lambda p,q,w=3.4:d.line([p,q],fill=255,width=int(w*K))
def at(i): x,y=c(i); return lambda a,b:(x+a*K,y+b*K)
q=at(0); d.polygon([q(-21,0),q(-1,-17),q(-1,-7),q(19,-7),q(19,7),q(-1,7),q(-1,17)],fill=255); q=at(3); d.polygon([q(21,0),q(1,-17),q(1,-7),q(-19,-7),q(-19,7),q(1,7),q(1,17)],fill=255)
q=at(1); d.pieslice([*q(-8,-15),*q(22,15)],-90,90,fill=255); [L(q(1,y),q(-20,y)) for y in(-12,-4,4,12)]
q=at(2); d.ellipse([*q(-15,-15),*q(15,15)],outline=255,width=int(3.4*K)); d.text(q(0,0),'P',font=fo(24),fill=255,anchor='mm'); d.arc([*q(-22,-20),*q(18,20)],140,220,fill=255,width=int(3*K)); d.arc([*q(-18,-20),*q(22,20)],-40,40,fill=255,width=int(3*K))
q=at(4); [d.rounded_rectangle([*q(a-4,b-8),*q(a+4,b+8)],2*K,fill=255) for a in(-17,17) for b in(-9,9)]; L(q(-17,-9),q(17,-9)); L(q(-17,9),q(17,9)); L(q(0,-9),q(0,9)); L(q(-7,3),q(7,-3)); L(q(-7,-3),q(7,3))
q=at(5); d.ellipse([*q(-13,-13),*q(13,13)],outline=255,width=int(3.2*K)); L(q(0,-8),q(0,3),4); d.ellipse([*q(-2.4,5.5),*q(2.4,10)],fill=255); d.arc([*q(-21,-18),*q(15,18)],140,220,fill=255,width=int(3*K)); d.arc([*q(-15,-18),*q(21,18)],-40,40,fill=255,width=int(3*K))
q=at(6); d.arc([*q(-17,-15),*q(17,19)],150,390,fill=255,width=int(3.2*K)); L(q(0,3),q(9,-7)); d.polygon([q(-19,-17),q(-7,-15),q(-14,-6)],fill=255)
q=at(7); d.rectangle([*q(-14,-15),*q(5,15)],outline=255,width=int(3.2*K)); d.rectangle([*q(-9,-10),*q(0,-3)],fill=255); L(q(-17,15),q(8,15)); d.line([q(5,-7),q(13,-3),q(13,10),q(9,10)],fill=255,width=int(3*K))
ic.resize((W,H),Image.LANCZOS).save(O+'/cluster_i.png')
# couro (normal) e madeira
R=np.random.default_rng(4); S=256; f=np.fft.fftfreq(S)*S; fr=np.hypot(*np.meshgrid(f,f)); g=np.stack(np.meshgrid(np.arange(S),np.arange(S)),-1).reshape(-1,2); from scipy.spatial import cKDTree
p=R.uniform(0,S,(1100,2)); q=np.vstack([p+[a*S,b*S] for a in(-1,0,1) for b in(-1,0,1)]); D=cKDTree(q).query(g,k=2)[0]; h=np.clip((D[:,1]-D[:,0]).reshape(S,S)/3.2,0,1)**.6; h=ndi.gaussian_filter(h,.8,mode='wrap'); dx=(np.roll(h,-1,1)-np.roll(h,1,1))*.9; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*.9; l=1/np.sqrt(dx*dx+dy*dy+1)
Image.fromarray((np.dstack([-dx*l*.5+.5,dy*l*.5+.5,l*.5+.5])*255).astype('u1')).save(O+'/leather_n.png')
y,x=np.mgrid[0:S,0:512]; n=np.fft.ifft2(np.fft.fft2(R.normal(size=(S,512)))*np.exp(-(np.fft.fftfreq(S)[:,None]*S/14)**2-(np.fft.fftfreq(512)[None]*512/3)**2)).real; n/=n.std(); v=.5+.5*np.sin((y/S*9+n*.9)*2*math.pi); gr=ndi.gaussian_filter(R.normal(size=(S,512)),(.5,14),mode='wrap'); gr/=gr.std(); v=np.clip(v*.7+.15+gr*.09,0,1)[...,None]
Image.fromarray((np.array([58,24,10])*(1-v)+np.array([142,74,34])*v).astype('u1')).save(O+'/woodtrim.png')

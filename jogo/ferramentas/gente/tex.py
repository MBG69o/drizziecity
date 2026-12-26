from gente import *
from PIL import Image,ImageFilter,ImageDraw
T=A+'textures/'; S=1024; os.makedirs('cam',exist_ok=True)
def ab(n,mode='RGB'): 
    for e in('.jpg','.png'):
        if os.path.exists(T+n+e): return Image.open(T+n+e).convert('RGBA').convert(mode)
    raise Exception(n)
def pele(mix,sat=1,br=1):
    t=0
    for n,w in mix.items(): t=t+np.asarray(ab('skin_'+n).resize((2048,2048)),float)*w
    t=np.clip(t*br,0,255); im=Image.fromarray(t.astype('u1')); o=Image.new('RGB',(S,S)); c=lambda u0,v0,u1,v1:im.crop((int(u0*2048),int((1-v1)*2048),int(u1*2048),int((1-v0)*2048)))
    L=Image.LANCZOS; o.paste(c(.64,.145,.996,.82).resize((512,1024),L),(0,0)); o.paste(im.resize((512,614),L),(512,0)); o.paste(c(.36,.008,.764,.2).resize((512,410),L),(512,614)); return o.filter(ImageFilter.UnsharpMask(1.2,60,2))
P={'pMj':dict(young_caucasian_male_bare=.4,young_african_male_bare=.35,young_asian_male_bare=.25),'pMm':dict(middleage_caucasian_male_bare=.45,middleage_african_male_bare=.3,middleage_asian_male_bare=.25),'pMv':dict(old_caucasian_male_bare=.5,old_african_male_bare=.3,old_asian_male_bare=.2),'pMn':dict(young_african_male_bare=.75,middleage_caucasian_male_bare=.25),'pFj':dict(young_caucasian_female_bare=.45,young_african_female_bare=.3,young_asian_female_bare=.25),'pFm':dict(middleage_caucasian_female_bare=.4,middleage_african_female_bare=.35,middleage_asian_female_bare=.25),'pFv':dict(old_caucasian_female_bare=.45,old_african_female_bare=.35,old_asian_female_bare=.2),'pFn':dict(young_african_female_bare=.75,middleage_caucasian_female_bare=.25)}
def salva(n,im,q=82): im.save(f'cam/{n}.webp',quality=q,method=6,exact=False); print(n,os.path.getsize(f'cam/{n}.webp')//1024,'KB',end='; ')
for n,m in P.items(): salva(n,pele(m),92)
# roupas em cinza
def limpa(a,x,y,r,dx,dy): # copia tecido vizinho por cima do emblema
    Y,X=np.mgrid[0:S,0:S]; d=np.hypot(X-x,Y-y); w=np.clip((r-d)/14,0,1); s=np.roll(a,(-dy,-dx),(0,1)); return a*(1-w)+s*w
for k,f in ROUPA.items():
    im=ab('outfit_'+f+'_dye','L').resize((S,S),Image.LANCZOS); a=np.asarray(im,float)
    if k=='m04': a=limpa(a,.56*S,.165*S,72,-int(.37*S),20)
    if k=='m02': a=limpa(a,.56*S,.165*S,72,-int(.385*S),20)
    if k in('f01','f02'): a=limpa(a,.795*S,.235*S,95,-int(.53*S),0)
    if k in('m03','fe','m05'): a=np.where(a>70,a*.28+205*.72,a)
    if k=='macacao': a[:, :]=np.maximum(a,60)
    if k=='m06': 
        rs=np.random.RandomState(3); n=np.asarray(Image.fromarray((rs.rand(24,24)*255).astype('u1')).resize((S,S),Image.BICUBIC),float); a=np.where(a>250,232+n*.07,a)
    a=np.clip(a*(228/ max(np.percentile(a,90),1)),0,255); salva(k,Image.fromarray(a.astype('u1')).convert('RGB'),74)
q=Image.new('RGB',(S,S))
pos=[(0,0),(512,0),(0,512),(512,512)]
for k,i in SAP.items(): q.paste(ab('outfit_'+k,'L').resize((512,512),Image.LANCZOS).convert('RGB').point(lambda v,g=(3.2 if k=='shoes03' else 1.35):min(255,int(v*g+18))) if k in('shoes01','shoes03','shoes02') else ab('outfit_'+k).resize((512,512),Image.LANCZOS),pos[i])
salva('sap',q)
for c in('cab1','cab2','cab3'):
    q=Image.new('RGBA',(S,S))
    for k,(l,i) in CAB.items():
        if l!=c: continue
        t=ab('hair_'+k+'_dye','RGBA'); al=ab('hair_'+k,'RGBA').split()[3].resize(t.size); g=np.asarray(t.convert('RGB').convert('L'),float); aa=np.asarray(al,float); m=aa>40; g=g*(170/max(1,g[m].mean())); B=Image.fromarray(np.clip(g,0,255).astype('u1'))
        # sangra a cor pra fora do alfa
        bl=Image.fromarray(np.where(m,np.clip(g,0,255),150).astype('u1')).filter(ImageFilter.GaussianBlur(6)); B=Image.composite(B,bl,Image.fromarray((m*255).astype('u1'))); q.paste(Image.merge('RGBA',(B,B,B,al)).resize((512,512),Image.LANCZOS),pos[i])
    salva(c,q,78)
q=Image.new('RGBA',(S,S),(150,150,150,0)); e=ab('eyes_darkbrown').resize((512,512),Image.LANCZOS); q.paste(e.convert('RGBA'),(0,0))
def faixa(n,h0,h1,box):
    t=ab(n,'RGBA').resize((512,512),Image.LANCZOS); return t
b=ab('eyebrows_eyebrow009','RGBA').resize((512,256),Image.LANCZOS); al=b.split()[3]; g=Image.new('L',(512,256),150); q.paste(Image.merge('RGBA',(g,g,g,al)),(512,0))
c=ab('eyelashes_eyelashes02','RGBA').resize((512,256),Image.LANCZOS); g=Image.new('L',(512,256),12); q.paste(Image.merge('RGBA',(g,g,g,c.split()[3])),(512,256))
# barba: fios com densidade crescente (v=0 borda, v=1 cheio) no quadrante inferior direito
rs=np.random.RandomState(5); f=Image.new('L',(1024,1024),0); g=Image.new('L',(1024,1024),120); D=ImageDraw.Draw(f); G=ImageDraw.Draw(g)
for i in range(26000):
    x=rs.rand()*1024; v=rs.rand()**.7; y=(1-v*.92)*1024; 
    if rs.rand()>min(1,v*2.6+.05): continue
    L_=16+rs.rand()*22; dx=(rs.rand()-.5)*16; D.line((x,y,x+dx,y+L_),fill=int(150+rs.rand()*105),width=2); c_=int(60+rs.rand()*150); G.line((x,y,x+dx,y+L_),fill=c_,width=2)
f=f.resize((512,512),Image.LANCZOS); g=g.resize((512,512),Image.LANCZOS); q.paste(Image.merge('RGBA',(g,g,g,f)),(512,512)); salva('misc',q,88)

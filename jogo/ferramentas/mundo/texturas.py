# Texturas do mundo: cor + relevo/aspereza, 1024 px, todas repetíveis. Uso: python3 texturas.py <pasta asset do aframe-enviropacks> <saida.js>
import sys,base64,io,json
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
A,OUT=sys.argv[1],sys.argv[2]; N=1024; Y,X=np.mgrid[0:N,0:N]/N
def ru(s,b,lo=0,hi=1e9,an=(1,1)):
    r=np.random.default_rng(s); f=np.fft.fft2(r.standard_normal((N,N))); k=np.fft.fftfreq(N)*N; q=np.hypot(k[:,None]*an[1],k[None]*an[0]); q[0,0]=1; g=q**-b*((q>=lo)&(q<=hi)); g[0,0]=0; v=np.fft.ifft2(f*g).real; return v/v.std()
def s01(v,a,b): t=np.clip((v-a)/(b-a),0,1); return t*t*(3-2*t)
def C(h): return np.array([int(h[i:i+2],16) for i in(1,3,5)])/255
def cor(h,m=1): return np.ones((N,N,3))*C(h)*(m[...,None] if hasattr(m,'ndim') else m)
def mx(a,b,t): t=np.asarray(t)[...,None] if np.ndim(t)==2 else t; return a*(1-t)+b*t
def foto(n,ex=None,k='diff'):
    import glob; f=[x for x in glob.glob(f'{A}/{n}_2k_jpg/*') if ('_'+k+'_') in x.lower()][0]; return np.asarray(Image.open(f).convert('RGB').resize((N,N),Image.LANCZOS))/255.
def lum(a): return a@np.array([.3,.59,.11])
def bl(h,s): # borrao repetivel
    k=np.fft.fftfreq(N); g=np.exp(-2*(np.pi*s)**2*(k[:,None]**2+k[None]**2)); return np.fft.ifft2(np.fft.fft2(h)*g).real
def desenho(f,fundo=0,q=2):
    im=Image.new('L',(N*q,N*q),fundo); f(ImageDraw.Draw(im),N*q); return np.asarray(im.resize((N,N),Image.LANCZOS))/255.
f1,f2,f3=ru(1,1.0,1,200),ru(2,1.6,1,60),ru(3,.3,60,400); g1=ru(4,1.2,2,300); g2=ru(5,1.8,1,30)
L={}
def poe(n,c,h,r): L[n]=(np.clip(c,0,1),np.clip(h,0,1),np.clip(r,0,1)*np.ones((N,N)))
poe('liso',cor('#ffffff',.97+.012*f1),.5+.006*f1,.7)
# reboco pintado: rolo, manchas de escorrido, descascado
desc=s01(g2*.6+g1*.5,1.55,1.75); esc=s01(ru(6,1.3,1,200,(1,9)),.6,2.6)*.10
poe('reboco',mx(cor('#f3f1ec',1+.018*f1+.02*g2-esc),cor('#c9b79e',1+.05*f3),desc*.85),.5+.022*f3+.03*f1-.10*desc,.86+.03*f1)
# telha colonial: capa e canal
col,lin=10,6; u=X*col%1; ci=np.floor(X*col); v=Y*lin%1; li=np.floor(Y*lin); rg=np.random.default_rng(3); tv=rg.random((lin,col*2)); capa=np.sqrt(np.clip(1-((u-.5)/.30)**2,0,1)); canal=np.clip(np.abs(u-.5)*2,0,1); canal=.30*(1-np.sqrt(np.clip(1-((1-canal)/.62)**2,0,1))); eh=capa>.02; hh=np.where(eh,.38+.5*capa,canal)+.10*(v)*np.where(eh,1,.6)
i2=(ci*2+eh).astype(int)%(col*2); tint=.80+.34*tv[li.astype(int)%lin,i2]; borda=s01(v,.93,1.0); som=np.where(eh,.72+.36*capa,.42+.75*np.clip(np.abs(u-.5)*2-.55,0,1)/.45*.5)
c=mx(cor('#b8623c'),cor('#d08a5c'),s01(tv[(li.astype(int)+2)%lin,i2]*np.ones((N,N)),.5,1)*.6)*(tint*som*(1-.45*borda)*(1+.05*f1))[...,None]; liq=s01(g1*.7+f2*.5,.9,2.0); c=mx(c,cor('#4a4438',.9+.1*f3),liq*.55)
poe('telha',c,hh*.85+.01*f3,.88)
def porta(d,q):
    e=q/256; d.rectangle([0,0,q,q],fill=60)
    for a in(4,131):
        d.rectangle([a*e,4*e,(a+121)*e,q],fill=190)
        for y0,y1 in((14,86),(96,150),(160,244)): d.rectangle([(a+16)*e,y0*e,(a+105)*e,y1*e],fill=110); d.rectangle([(a+26)*e,(y0+10)*e,(a+95)*e,(y1-10)*e],fill=200)
h=bl(desenho(porta),2.2); vz=ru(7,1.2,2,300,(1,14)); oc=np.clip(.55+h*.62,0,1); c=cor('#f0eeea',(.99+.025*vz)*oc); m=((X-.555)**2+(Y-.53)**2)<.00035; c[m]=C('#c9a040'); m2=(abs(X-.555)<.012)&(abs(Y-.57)<.022); c[m2]=C('#8a7030'); poe('porta',c,h*.9+.008*vz+m*.1,np.where(m,.25,.5+.04*vz))
def jan(d,q):
    e=q/256; d.rectangle([0,0,q,q],fill=210)
    for a in(12,132):
        d.rectangle([a*e,12*e,(a+112)*e,244*e],fill=170)
        for r in((14,16,98,54),(14,60,98,98)): d.rectangle([(a+r[0]-4)*e,(12+r[1]-4)*e,(a+r[2]+4)*e,(12+r[3])*e],fill=10)
        for j in range(11):
            y=(122+j*10.4)*e; d.rectangle([(a+10)*e,y,(a+102)*e,y+8.2*e],fill=90)
            for z in range(9): d.line([(a+10)*e,y+z*.9*e,(a+102)*e,y+z*.9*e],fill=int(60+z*17),width=int(e)+1)
h0=desenho(jan); vid=h0<.07; h=bl(h0,1.2); oc=np.clip(.45+h*.75,0,1); c=cor('#efece6',(.99+.02*vz)*oc); ref=np.clip(.5+.5*np.sin((X+Y)*9+f2*.4),0,1); c=np.where(vid[...,None],mx(cor('#141c22'),cor('#4d626e'),ref*.6),c); poe('janela',c,h*.9,np.where(vid,.07,.55))
# porta de rolo
v=Y*24%1; h=np.sin(v*np.pi)**.6; suj=s01(g1+f2*.4,1.2,2.6); c=cor('#dfe0df',(.66+.36*h)*(1+.02*vz)); c=mx(c,cor('#8a6444'),suj*.4); bx=Y>.955; c=np.where(bx[...,None],cor('#77797b'),c); m=(abs(X-.5)<.05)&(abs(Y-.93)<.014); c[m]=C('#33363a'); poe('rolo',c,h*.8,.45+.2*suj)
# cobogó
u,v=X*4%1-.5,Y*4%1-.5; r=np.hypot(u,v); pet=np.minimum.reduce([np.hypot(u-a,v-b) for a in(-.5,.5) for b in(-.5,.5)]); fur=((r<.40)&(pet>.36)); jt=np.maximum(abs(u),abs(v))>.485; h=np.where(fur,0,1-.3*jt); h=bl(h,2.5); poe('cobogo',cor('#ddd3c3',(.25+.75*h)*(1+.04*f1)),h*.9,.9)
# tijolo de oito furos deitado
nl,nc=14,7; li=np.floor(Y*nl); u=(X*nc+(li%2)*.5)%1; ci=np.floor((X*nc+(li%2)*.5))%nc; v=Y*nl%1; tv=np.random.default_rng(5).random((nl,nc)); d=np.minimum(np.minimum(u,1-u)*N/nc,np.minimum(v,1-v)*N/nl)+f1*1.6; br=s01(d,4,9); ra=.5+.5*np.sin(v*np.pi*2*7); c=mx(cor('#a99c8c',.95+.07*f3),mx(cor('#b5603a'),cor('#d28a5e'),tv[li.astype(int),ci.astype(int)])*(.93+.05*ra+.05*f1)[...,None],br); poe('tijolo',c,.35+.45*br+.05*ra*br+.02*f3,.92)
poe('concreto',mx(cor('#c4bfb5',1+.045*f1+.05*g2),cor('#7d766a'),s01(g1*.6+g2*.7,1.0,2.4)*.45)*(1-.35*s01(-ru(8,.6,20,400),2.4,3.0))[...,None],.5+.03*f1+.03*f3-.2*s01(-ru(8,.6,20,400),2.4,3.0),.88)
# azulejo português
def azu(d,q):
    n=q/5
    for i in range(5):
        for j in range(5):
            x,y=i*n,j*n; k=n/100
            for a in range(4):
                cx,cy=[(x,y),(x+n,y),(x+n,y+n),(x,y+n)][a]; d.ellipse([cx-46*k,cy-46*k,cx+46*k,cy+46*k],outline=230,width=int(7*k)); d.ellipse([cx-28*k,cy-28*k,cx+28*k,cy+28*k],fill=150)
            for t in range(8):
                an=t*np.pi/4; px,py=x+n/2+np.cos(an)*22*k,y+n/2+np.sin(an)*22*k; d.ellipse([px-9*k,py-9*k,px+9*k,py+9*k],fill=235)
            d.ellipse([x+n/2-11*k,y+n/2-11*k,x+n/2+11*k,y+n/2+11*k],fill=120)
z=desenho(azu); u,v=X*5%1,Y*5%1; jt=np.minimum(np.minimum(u,1-u),np.minimum(v,1-v))<.014; c=mx(cor('#f6f5f0'),cor('#2a5a9c'),z*.9); c=np.where(jt[...,None],cor('#b9b2a4'),c); poe('azulejo',c*(1+.012*f1)[...,None],np.where(jt,.35,.6)+.01*g1,np.where(jt,.9,.14))
# vitrine
def vit(d,q):
    d.rectangle([0,0,q,q],fill=255)
    for i in range(4): d.rectangle([q*(i/4+.012),q*.27,q*(i/4+.238),q*.96],fill=0); d.rectangle([q*(i/4+.012),q*.03,q*(i/4+.238),q*.245],fill=0)
h=desenho(vit); gl=h<.3; c=mx(cor('#16212a'),cor('#5a717d'),np.clip(.5+.5*np.sin((X*1.3+Y)*8+f2*.5),0,1)*.55); prat=(np.abs((Y*7)%1-.5)>.42)&(Y>.4); it=np.random.default_rng(9).random((7,32,3)); q_=it[(Y*7).astype(int),(X*32).astype(int)]; c=np.where(((Y>.4)&((Y*7%1)>.35)&((X*32%1)>.15))[...,None],c*.5+(q_*.35+q_.mean(2,keepdims=True)*.65)*np.array([.34,.28,.22]),c); c=np.where((prat)[...,None],c*.6,c); c=np.where(gl[...,None],c,cor('#c9ccce')); poe('vidro',c,bl(h,1.5)*.8,np.where(gl,.06,.35))
b=foto('bark_brown_02'); lb=lum(b)[...,None]; b=np.clip(lb*.75+b*.25,0,1)*1.75; poe('casca',b,lum(foto('bark_brown_02',k='disp')),.92)
def folhas(sem,n,lg,cp,modo):
    q=2; im=Image.new('L',(N*q,N*q),0); al=Image.new('L',(N*q,N*q),0); hi=Image.new('L',(N*q,N*q),128); r=np.random.default_rng(sem); D=[ImageDraw.Draw(z) for z in(im,al,hi)]; Q=N*q
    def folha(x,y,a,l,w,t):
        ca,sa=np.cos(a),np.sin(a); P=[(0,0),(.18,.55),(.45,1),(.75,.7),(1,0),(.75,-.7),(.45,-1),(.18,-.55)]; pts=[(x+(p*l*ca-o*w*sa),y+(p*l*sa+o*w*ca)) for p,o in P]; D[0].polygon(pts,fill=int(t)); D[1].polygon(pts,fill=255); D[2].polygon(pts[:5],fill=int(150)); D[2].polygon([pts[0]]+pts[4:],fill=int(100)); D[0].polygon([pts[0]]+pts[4:],fill=int(t*.86)); D[0].line([pts[0],pts[4]],fill=int(min(255,t*1.22)),width=3)
    if modo=='copa':
        for g in range(n):
            a=r.random()*6.283; R=(r.random()**.6)*.36*Q; x,y=Q/2+np.cos(a)*R,Q/2+np.sin(a)*R; an=r.random()*6.283; le=lg*(.8+.6*r.random())*Q; prof=g/n
            D[0].line([(x,y),(x+np.cos(an)*le*2.4,y+np.sin(an)*le*2.4)],fill=70,width=4); D[1].line([(x,y),(x+np.cos(an)*le*2.4,y+np.sin(an)*le*2.4)],fill=255,width=4)
            for k in range(cp):
                t=k/cp; s=1 if k%2 else -1; folha(x+np.cos(an)*le*2.4*t,y+np.sin(an)*le*2.4*t,an+s*(.75+.3*r.random()),le,le*.26,90+110*prof+40*r.random())
    else:
        D[0].line([(Q*.5,Q),(Q*.5,Q*.02)],fill=170,width=26); D[1].line([(Q*.5,Q),(Q*.5,Q*.02)],fill=255,width=26)
        for k in range(150):
            t=k/150; y=Q*(1-t*.97)
            for s in(-1,1):
                l=Q*.47*np.sin(min(1,.25+t*1.1)*np.pi*.62+.35)*(1-.75*max(0,t-.6)/.4); folha(Q*.5,y,-np.pi/2+s*(1.15-.65*t+r.normal()*.05),l,Q*.0075,120+95*r.random())
    d=lambda z:np.asarray(z.resize((N,N),Image.LANCZOS))/255.
    c,a,h=d(im),d(al),d(hi); m=c[a>.5].mean(); c=np.where(a>.02,c/np.maximum(a,.2),m); return cor('#ffffff',c),h,a
poe('folha',*folhas(11,150,.05,9,'copa'))
p=foto('forrest_ground_03'); poe('palha',np.clip(lum(p)[...,None]*1.0+p*.75,0,1),np.clip(.5+(lum(p)-bl(lum(p),14))*2.2,0,1),.95)
p=foto('rock_05'); lp=lum(p)[...,None]; poe('pedra',np.clip((lp*.6+p*.4)*1.75,0,1),lum(foto('rock_05',k='disp')),.88)
def gra(d,q):
    e=q/256
    for i in range(13): d.rectangle([(i*20.5+3)*e,0,(i*20.5+8)*e,q],fill=220)
    for y in(12,128,232): d.rectangle([0,y*e,q,(y+8)*e],fill=255)
    for i in range(12): d.ellipse([(i*20.5+7)*e,60*e,(i*20.5+24)*e,77*e],outline=220,width=int(3.5*e))
h=desenho(gra); c=mx(cor('#201c18'),cor('#f0f0f0',.85+.1*bl(h,3)),h); poe('grade',c,bl(h,1.5)*.9,np.where(h>.5,.45,.95))
p=foto('sandstone_cracks'); lp=lum(p); poe('terra',p,np.clip(.5+(lp-bl(lp,40))*2.0,0,1),.96)
p=foto('forrest_ground_03'); lp=lum(p); poe('capim',p,np.clip(.5+(lp-bl(lp,20))*2.4,0,1),.96)
# cascalho e areia de riacho
def pedrinhas(s,n,rmin,rmax):
    r=np.random.default_rng(s); H=np.zeros((N,N)); T=np.zeros((N,N)); 
    for _ in range(n):
        x,y=r.integers(0,N,2); R=r.uniform(rmin,rmax); a=r.uniform(.65,1); th=r.random()*3; k=int(R)+2; yy,xx=np.mgrid[-k:k+1,-k:k+1]; u=(xx*np.cos(th)+yy*np.sin(th))/R; v=(yy*np.cos(th)-xx*np.sin(th))/(R*a); z=np.sqrt(np.clip(1-u*u-v*v,0,1))*R/rmax; iy,ix=(yy+y)%N,(xx+x)%N; m=z>H[iy,ix]; H[iy,ix]=np.where(m,z,H[iy,ix]); T[iy,ix]=np.where(m,r.random(),T[iy,ix])
    return H,T
H,T=pedrinhas(4,2600,3,15); m=H>0; c=mx(cor('#cdb189',1+.05*f1+.05*g2),mx(cor('#8f8478'),cor('#d9c9b4'),T),s01(H,.05,.2)); poe('areia',c*(.8+.25*s01(H,0,.6)+.12*(~m))[...,None],.3+.6*H+.03*f3,.93)
# asfalto usado: agregado aparente, remendos, trincas
H,T=pedrinhas(8,34000,1.6,4.6); rem=s01(g2,.95,1.0)
cr=np.abs(ru(12,1.5,2,80)); tr=(1-s01(cr,.006,.030))*s01(ru(13,2,1,8),.1,.8); c=mx(cor('#4b4a4a',1+.05*g2),mx(cor('#5f5d5b'),cor('#96918a'),T**3),s01(H,.15,.6)*.75); c=c*(1-.16*rem)[...,None]; c=mx(c,cor('#8d7a62'),s01(f2+g1*.4,1.2,3)*.35); c=c*(1-.6*tr)[...,None]; poe('asfalto',c*(1+.03*f1)[...,None],.45+.28*H-.35*tr+.02*f1,.90-.07*T)
# paralelepípedo de granito
nl,nc=12,8; w=.10*ru(14,2,1,14),.07*ru(15,2,1,14); yy=Y*nl+w[1]; li=np.floor(yy)%nl; xx=X*nc+(li%2)*.5+w[0]; ci=np.floor(xx)%nc; u,v=xx%1,yy%1; R=np.random.default_rng(6).random((nl,nc,3)); t=R[li.astype(int),ci.astype(int)]; du=np.minimum(u,1-u)*N/nc; dv=np.minimum(v,1-v)*N/nl; d=np.minimum(du,dv)-np.clip(16-np.minimum(du,60),0,16)*np.clip(16-np.minimum(dv,60),0,16)*.05+f1*2.2; b=s01(d,5,24); st=s01(d,5,9); c=mx(cor('#84684a',.9+.08*f3+.05*f1),mx(cor('#77736d'),cor('#a8a29a'),t[...,0])*(1+.09*ru(16,.7,20,400))[...,None]*(1+.08*(t[...,1:2]-.5)*np.array([1,0,-1.])),st)*(.62+.42*b)[...,None]; poe('paralele',c,.15+.72*b*(.8+.2*t[...,2])+.03*f1,.86-.12*b)
p=foto('sandstone_cracks'); H,T=pedrinhas(21,900,2,9); lp=lum(np.roll(p,300,0)); c=mx(np.roll(p,300,0)*np.array([.86,.80,.74]),mx(cor('#8a7460'),cor('#c9b294'),T),s01(H,.1,.35)*.8)*(1+.05*g2)[...,None]; poe('barro',c,np.clip(.45+(lp-bl(lp,30))*1.6+.4*H,0,1),.96)
u,v=X*2%1,Y*2%1; ci=(np.floor(X*2)+2*np.floor(Y*2)).astype(int); jt=np.minimum(np.minimum(u,1-u),np.minimum(v,1-v)); j=s01(jt+f1*.0015,.004,.012); tr=(1-s01(np.abs(ru(22,1.6,2,60)),.004,.02))*s01(ru(23,2,1,6),.5,1); c=cor('#b5aea2',(1+.04*f1+.05*g2)*np.array([.95,1.05,1.0,.9])[ci]); c=mx(c,cor('#7a6a56'),s01(g1*.7+g2*.6,1.0,2.6)*.5)*(.45+.55*j)[...,None]*(1-.5*tr)[...,None]; poe('calcada',c,.25+.4*j+.03*f1+.02*f3-.2*tr,.9)
poe('fronde',*folhas(12,0,0,0,'fronde'))
def tufo():
    q=2; Q=N*q; a=Image.new('L',(Q,Q),0); c=Image.new('L',(Q,Q),0); da,dc=ImageDraw.Draw(a),ImageDraw.Draw(c); r=np.random.default_rng(31)
    for k in range(230):
        x=Q*(.5+r.normal()*.13); l=Q*r.uniform(.35,.97); cv=r.normal()*.30+(x/Q-.5)*1.1; w=Q*r.uniform(.003,.0065); E,D=[],[]
        for i in range(11):
            t=i/10; px=x+cv*l*t*t*.8; py=Q-l*t*(1-.18*abs(cv)*t); ww=w*(1-t)**.7+1; E.append((px-ww,py)); D.append((px+ww,py))
        P=E+D[::-1]; t=int(100+140*r.random()); dc.polygon(P,fill=t); da.polygon(P,fill=255)
    d=lambda z:np.asarray(z.resize((N,N),Image.LANCZOS))/255.; c,a=d(c),d(a); m=c[a>.5].mean(); c=np.where(a>.02,c/np.maximum(a,.2),m); return cor('#ffffff',c*(.45+.6*(1-Y))),.5*np.ones((N,N)),a
poe('tufo',*tufo())
O=['liso','reboco','telha','porta','janela','rolo','cobogo','tijolo','concreto','azulejo','vidro','casca','folha','palha','pedra','grade','terra','capim','areia','asfalto','paralele','barro','calcada','fronde','tufo']
def web(a,m,q): b=io.BytesIO(); Image.fromarray((np.clip(a,0,1)*255+.5).astype('u1'),m).save(b,'WEBP',quality=q,method=6); return base64.b64encode(b.getvalue()).decode()
pk=[]; vis=Image.new('RGB',(256*8,256*8)); 
for i,n in enumerate(O):
    c,h,r=L[n]; m=((c**2.2).mean((0,1))).round(4).tolist(); a,b=web(c,'RGB',(70 if n in('casca','palha','pedra','capim','terra','barro') else 80) if i else 40),web(np.vstack([h,r]),'L',70 if n in('casca','palha','pedra','capim','terra','barro','asfalto','areia') else 82); pk.append([n,m,a,b]); print(n,m,len(a)//1024,len(b)//1024); vis.paste(Image.fromarray((c*255).astype('u1')).resize((256,256)),(i%8*256,i//8*512)); vis.paste(Image.fromarray((h*255).astype('u1')).resize((256,256)),(i%8*256,i//8*512+256))
vis.save(OUT+'.png'); open(OUT,'w').write('window.TEXTURAS='+json.dumps(pk,separators=(',',':'))+';'); print(sum(len(p[2])+len(p[3]) for p in pk)/1e6)

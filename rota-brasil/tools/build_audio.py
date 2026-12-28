"""Sintetiza todos os sons e as 3 musicas originais do radio."""
import numpy as np, sys, subprocess, os
from scipy import signal as sg
from concurrent.futures import ThreadPoolExecutor
O=sys.argv[1]; SR=44100; R=np.random.default_rng(5); jobs=[]
def save(n,x,g=.9,st=False):
    x=x/np.abs(x).max()*g; p=subprocess.run(['ffmpeg','-y','-loglevel','error','-f','f32le','-ar',str(SR),'-ac','2' if st else '1','-i','-','-c:a','libvorbis','-q:a','4',f'{O}/{n}.ogg'],input=x.astype('<f4').tobytes(),check=True)
def filt(x,lo,hi): return sg.sosfilt(sg.butter(2,[lo,hi],'band',fs=SR,output='sos'),x)
def loopnoise(T,shape):
    n=int(T*SR); F=np.fft.rfft(R.normal(size=n)); f=np.fft.rfftfreq(n,1/SR); return np.fft.irfft(F*shape(np.maximum(f,1)),n)
# motor diesel 6 cil: 1000 rpm -> 50 explosoes/s, loop exato
def engine(rpm,T,bright):
    n=int(T*SR); t=np.arange(n)/SR; fr=rpm/60*3; x=np.zeros(n); cyl=1+.16*R.uniform(-1,1,6); k=0
    while k/fr<T-1e-6:
        i=int(k/fr*SR); d=np.arange(int(.09*SR))/SR; p=np.exp(-d*46)*(np.sin(2*np.pi*(58+bright*22)*d)+.6*np.sin(2*np.pi*(121+bright*60)*d+.6)+.3*np.sin(2*np.pi*247*d))+np.exp(-d*160)*R.normal(size=len(d))*(.28+.4*bright); x[(i+np.arange(len(d)))%n]+=p*cyl[k%6]; k+=1
    x+=.12*np.sin(2*np.pi*fr/2*t)+loopnoise(T,lambda f:1/(1+(f/300)**2))*.0+.05*bright*np.sin(2*np.pi*round(1900*T)/T*t); return np.tanh(x*1.3)
save('engine',engine(1000,1.2,0)); save('engine_hi',engine(1600,.75,1))
save('road',loopnoise(4,lambda f:1/(1+(f/160)**1.6)*(f>30))); save('wind',loopnoise(5,lambda f:1/(1+(f/420)**2)*(f>80))*(1+.4*np.sin(2*np.pi*np.arange(5*SR)/SR/5*2))); save('rain',loopnoise(4,lambda f:(f/3000)**.5/(1+(f/6500)**3))+.0)
n=2*SR; t=np.arange(n)/SR; save('horn',np.tanh(2.2*sum(sg.sawtooth(2*np.pi*f*t)*a for f,a in((185,.5),(233,.4),(277,.35),(370,.12))))*.5)
def chirp_ins(T,fs_,rate): 
    n=int(T*SR); t=np.arange(n)/SR; x=np.zeros(n)
    for f,r,p in fs_: x+=np.sin(2*np.pi*round(f*T)/T*t)*np.clip(np.sin(2*np.pi*round(r*T)/T*t+p),0,1)**6*np.clip(np.sin(2*np.pi*round(rate*T)/T*t+p*2),0,1)
    return x
save('night',chirp_ins(6,[(4300,28,0),(3900,31,1),(4800,24,2),(2600,12,3)],.5)+loopnoise(6,lambda f:1/(1+(f/200)**2))*.4)
x=np.zeros(8*SR)
for i in range(22):
    f0=R.uniform(2200,4600); 
    for j in range(R.integers(2,6)):
        d=np.arange(int(.09*SR))/SR; s=int((R.uniform(0,7.2)*0+ (i*.35+j*.12))*SR); w=np.sin(2*np.pi*(f0+R.uniform(-500,900)*d/.09)*d)*np.hanning(len(d))*R.uniform(.2,1); x[(s+np.arange(len(d)))%len(x)]+=w
save('day',x+loopnoise(8,lambda f:1/(1+(f/300)**2))*.25,.6)
b=np.zeros(SR); b[:SR//2]=np.sin(2*np.pi*1150*np.arange(SR//2)/SR); save('beep',b,.5)
d=np.arange(int(.9*SR))/SR; save('air',filt(R.normal(size=len(d)),1500,9000)*np.exp(-d*5)*np.clip(d*60,0,1)); d=np.arange(int(.18*SR))/SR; save('gear',np.exp(-d*40)*(np.sin(2*np.pi*140*d)+.5*R.normal(size=len(d)))); d=np.arange(int(.05*SR))/SR; save('tick',np.exp(-d*180)*np.sin(2*np.pi*1900*d))
d=np.arange(int(1.4*SR))/SR; save('crash',np.tanh(3*(R.normal(size=len(d))*np.exp(-d*6)+sum(np.sin(2*np.pi*f*d)*np.exp(-d*k) for f,k in((310,5),(523,7),(841,9),(95,8)))))); d=np.arange(int(5*SR))/SR; save('thunder',sg.sosfilt(sg.butter(2,260,'low',fs=SR,output='sos'),R.normal(size=len(d)))*(np.exp(-d*.9)*(1+.8*np.sin(d*7+np.sin(d*3)*2)))*np.clip(d*20,0,1))
d=np.arange(int(.35*SR))/SR; save('door',np.exp(-d*22)*(np.sin(2*np.pi*82*d)*1.4+.5*filt(R.normal(size=len(d)),300,2500))); d=np.arange(int(.7*SR))/SR; save('cash',sum(np.sin(2*np.pi*f*(d-o))*np.exp(-(d-o)*9)*(d>o) for f,o in((1318,0),(1760,.09),(2637,.18)))); d=np.arange(int(.06*SR))/SR; save('ui',np.sin(2*np.pi*760*d)*np.exp(-d*70),.5)
# ---- musicas: cordas dedilhadas (Karplus-Strong), baixo, percussao, sanfona
def ks(f,T,br=.5):
    N=int(SR/f); buf=R.uniform(-1,1,N); buf=np.convolve(np.r_[buf,buf[:3]],[br,1-br],'same')[:N]; n=int(T*SR); ex=np.zeros(n); ex[:N]=buf; a=np.zeros(N+2); a[0]=1; a[N]=-.4975; a[N+1]=-.4975; return sg.lfilter([1],a,ex)*np.exp(-np.arange(n)/SR*.8)
def acc(f,T): t=np.arange(int(T*SR))/SR; e=np.clip(t*18,0,1)*np.clip((T-t)*14,0,1); return sum(sg.sawtooth(2*np.pi*f*k*(1+.0015*s)*t)*a for k,a in((1,.5),(2,.25)) for s in(-1,1))*e*(1+.12*np.sin(2*np.pi*5.5*t))*.3
def bass(f,T): t=np.arange(int(T*SR))/SR; return (np.sin(2*np.pi*f*t)+.3*np.sin(4*np.pi*f*t))*np.exp(-t*2.6)*np.clip(t*200,0,1)
mi=lambda m:440*2**((m-69)/12)
def song(nm,bpm,chords,pat,mel,style,swing=0):
    q=60/bpm; bar=4*q if style!=2 else 4*q; tot=int(len(chords)*bar*SR)+SR; Lc=np.zeros(tot); Rc=np.zeros(tot); cache={}
    def add(x,t,g,pan=.5): i=int(t*SR); x=x[:max(0,tot-i)]; Lc[i:i+len(x)]+=x*g*(1-pan)*1.4; Rc[i:i+len(x)]+=x*g*pan*1.4
    def pl(m,T): 
        if (m,T) not in cache: cache[(m,T)]=ks(mi(m),T)
        return cache[(m,T)]
    kick=lambda:(lambda d:np.sin(2*np.pi*(48+60*np.exp(-d*40))*d)*np.exp(-d*14))(np.arange(int(.3*SR))/SR); sh=lambda g:(lambda d:filt(R.normal(size=len(d)),5000,12000)*np.exp(-d*45)*g)(np.arange(int(.1*SR))/SR); tri=lambda:(lambda d:(np.sin(2*np.pi*4200*d)+.6*np.sin(2*np.pi*6350*d))*np.exp(-d*16))(np.arange(int(.25*SR))/SR); rim=lambda:(lambda d:np.sin(2*np.pi*820*d)*np.exp(-d*90))(np.arange(int(.06*SR))/SR)
    for b,(root,ty) in enumerate(chords):
        t0=b*bar; ch=[root+i for i in {'M':(0,4,7,12,16),'m':(0,3,7,12,15),'7':(0,4,7,10,16),'M7':(0,4,7,11,14),'m7':(0,3,7,10,14)}[ty]]
        for s,(n,g) in enumerate(pat):
            if n>=0: add(pl(ch[n],1.3),t0+s*bar/len(pat)+(swing*q/4 if s%2 else 0),.34*g,.38)
        for bt,iv in ((0,0),(1.5,7),(2,0),(3.5,7)) if style==1 else ((0,0),(2,7)) if style==0 else ((0,0),(1.5,0),(2,7),(3.5,7)): add(bass(mi(root-12+iv if root>50 else root+iv),.9),t0+bt*q,.5)
        if style==1:
            for bt in(0,1.5,2,3.5): add(kick(),t0+bt*q,.75)
            for k in range(16): add(tri(),t0+k*q/4,(.13 if k%4==2 else .05),.75)
        elif style==2:
            for k in range(16): add(sh(1),t0+k*q/4,.05+.04*(k%4==0),.7)
            for k in(0,3,6,10,13): add(rim(),t0+k*q/4,.22,.6)
        else:
            for k in range(8): add(sh(1),t0+k*q/2,.05+.05*(k%2),.65)
            add(kick(),t0,.5); add(kick(),t0+2*q,.4)
    for t,m,T in mel: add(acc(mi(m),T*q) if style!=2 else pl(m,max(1.,T*q)),t*q,.30 if style!=2 else .5,.62)
    x=np.stack([Lc,Rc],1); ir=np.exp(-np.arange(int(.9*SR))/SR*6)*R.normal(size=int(.9*SR))*.02; wet=np.stack([sg.fftconvolve(x[:,i],ir)[:tot] for i in(0,1)],1); x=np.tanh((x+wet)*.8); x[-SR:]*=np.linspace(1,0,SR)[:,None]; save(nm,x.ravel(),.85,True)
def melody(sc,ph,reps,barlen=4):
    o=[]
    for r,(tr) in enumerate(reps):
        for t,d,T in ph[r%len(ph)]: i=d+tr; o.append((r*barlen*2+t,sc[i%7]+12*(i//7),T))
    return o
G_=[67,69,71,72,74,76,78]; D_=[62,64,66,67,69,71,72]; F_=[65,67,69,70,72,74,76]
p1=[[(0,2,1.5),(1.5,3,.5),(2,4,2),(4,4,1),(5,3,1),(6,2,2)],[(0,1,1.5),(1.5,2,.5),(2,3,2),(4,2,1),(5,1,1),(6,0,2)]]
song('radio1',92,[(55,'M'),(55,'M'),(62,'7'),(62,'7'),(60,'M'),(55,'M'),(62,'7'),(55,'M')]*3,[(0,1),(3,.6),(2,.7),(4,.6),(1,.9),(3,.6),(2,.7),(3,.6)],melody(G_,p1,[0,0,2,0,0,1,3,2,0,0,2,0]),0)
p2=[[(0,4,.75),(.75,4,.75),(1.5,6,.5),(2,5,.75),(2.75,4,.75),(3.5,3,.5),(4,4,1.5),(6,2,.75),(6.75,3,.75)],[(0,4,.75),(.75,3,.75),(1.5,2,.5),(2,3,.75),(2.75,2,.75),(3.5,1,.5),(4,0,2.5)]]
song('radio2',112,[(50,'7'),(50,'7'),(55,'7'),(50,'7'),(57,'m'),(55,'M'),(50,'7'),(50,'7')]*4,[(0,1),(-1,0),(3,.8),(2,.6),(-1,0),(3,.8),(4,.7),(2,.6)],melody(D_,p2,[0,0,1,0,2,1,0,0]*2),1)
p3=[[(0,4,1.5),(1.5,3,1),(2.5,2,1.5),(4.5,4,1),(5.5,5,2)],[(0.5,3,1),(1.5,2,1),(2.5,1,1.5),(4.5,2,1),(5.5,0,2.4)]]
song('radio3',76,[(53,'M7'),(53,'M7'),(55,'7'),(55,'7'),(55,'m7'),(60,'7'),(53,'M7'),(60,'7')]*2,[(0,.9),(2,.6),(3,.6),(4,.7),(-1,0),(2,.7),(3,.6),(4,.7)],melody(F_,p3,[0,0,1,0,2,0,1,0]),2,.12)

import sys,json
from mh import *; from ilhas import ilhas; from quat import *
MIX=(.42,.33,.25)
# camadas da textura (ordem = indice)
CAM=['misc','pMj','pMm','pMv','pMn','pFj','pFm','pFv','pFn','m03','m04','m05','m06','m02','terno','linho','batina','macacao','f01','f02','fs','fe','saia','midi','renda','ftern','sap','cab1','cab2','cab3']
LC={n:i for i,n in enumerate(CAM)}
ROUPA=dict(m02='male_casualsuit02',m03='male_casualsuit03',m04='male_casualsuit04',m05='male_casualsuit05',m06='male_casualsuit06',macacao='male_worksuit01',terno='male_elegantsuit01',linho='toigo_male_double-breasted_suit',batina='mindfront_kimono',f01='female_casualsuit01',f02='female_casualsuit02',fs='female_sportsuit01',fe='female_elegantsuit01',saia='toigo_dress_with_tiered_skirt',midi='toigo_halter_dress_midi',ftern='toigo_female_suit',renda='toigo_bodice_dress_with_lace_ruffle_skirt')
CAB=dict(short01=('cab1',0),short02=('cab1',1),short04=('cab1',2),afro01=('cab1',3),ponytail01=('cab2',0),long01=('cab2',1),bob02=('cab2',2),braid01=('cab2',3),rehmanpolanski_hair_bun_brown=('cab3',0),elvs_double_mh_braid=('cab3',1),short03=('cab3',2))
SAP=dict(shoes01=0,shoes02=1,shoes06=2,shoes03=3)
Q4=[(0,.5),(.5,.5),(0,0),(.5,0)] # quadrantes (origem uv, y pra cima)
PELE,CAMISA,CALCA,CABELO,SAPATO,COLETE,FIXO,BARBA=range(8)
def zonas(r,q,uq,uv,P):
    il=ilhas(q,uq,len(uv)); z=np.zeros(len(q),int)
    for i in set(il):
        m=il==i; c=P[q[m]].reshape(-1,3); y1=c[:,1].max(); y0=c[:,1].min(); u=uv[uq[m]].reshape(-1,2).mean(0); k=CAMISA
        if r in('saia',): k=CAMISA if y0>1.5 else CALCA
        elif r in('renda',): k=CAMISA if y1>3 else CALCA
        elif r=='midi': k=CAMISA
        elif r=='macacao': k=CALCA if y1<5 or len(c)<300 else CAMISA
        elif r=='batina': k=CAMISA if u[0]<.95 and not(u[1]>.97) else FIXO
        elif r=='terno':
            k=CALCA if y1<2 and y1-y0>4 else COLETE
            if abs(c[:,0]).max()<.65 and y1>4: k=CAMISA
        elif r=='linho':
            k=CALCA if y1<2 and y1-y0>4 else COLETE
            if u[0]>.44 and u[1]>.7: k=CAMISA
            if u[1]>.7 and .49<u[0]<.55 and u[1]<.81: k=FIXO
        elif r=='ftern':
            k=CALCA if y1<2 and y1-y0>2 else COLETE
            if u[1]>.8 and u[0]>.6: k=CAMISA
        elif r=='m05':
            k=CALCA if y1<2 and y1-y0>4 else COLETE
            if (y0<.3 and abs(c[:,0]).min()<.15 and abs(c[:,0]).max()<1.75 and c[:,2].mean()>1.1 and y1>5) or (y0>5.4 and u[0]>.6 or y0>5.55): k=CAMISA
        else: k=CALCA if y1<2 else CAMISA
        z[m]=k
    return z
def barba_mask(tipo):
    B=BASE; x=np.abs(B[:,0]); y=B[:,1]; z=B[:,2]; s=lambda a,b,v:np.clip((v-a)/(b-a),0,1)
    big=np.minimum.reduce([s(.44,.30,x),s(6.66,6.73,y),s(6.93,6.83,y+x*.12),s(1.1,1.3,z)])
    topo=6.42+np.clip(x-.28,0,1)*1.05
    quei=np.minimum.reduce([s(topo+.05,topo-.06,y) if 0 else np.clip((topo+.06-y)/.14,0,1),s(5.9,6.08,y+ (1.2-z)*.10),s(.12,.42,z)])
    lab=np.minimum.reduce([s(.40,.30,x),s(6.36,6.46,y)]); quei=np.where(lab>0,np.minimum(quei,1-lab),quei)
    canto=np.minimum.reduce([s(.30,.36,x),s(.56,.46,x),s(6.3,6.4,y),s(6.85,6.75,y),s(1.0,1.15,z)])
    nk=np.clip((y-(6.02+np.clip(1.15-z,0,2)*.60))/.10,0,1); quei=np.minimum(quei,nk)
    if tipo=='bigode': return big
    if tipo=='cavanhaque': return np.maximum(np.maximum(big,canto),np.where(x<.5,quei,quei*s(.62,.5,x)))
    return np.maximum(np.maximum(big,quei),canto)
def modelo(nome,s):
    V=corpo(s.get('sexo','male'),s.get('idade',.5),s.get('musc',.5),s.get('peso',.5),s.get('alt',.5),s.get('prop',.55),s.get('raca',MIX),s.get('extra',{}))
    PP=[]; hid=set(); fem=s.get('sexo')=='female'; r=s.get('roupa')
    def add(m,cam,z,q=None,lod=1): m['cam']=LC[cam]; m['z']=np.full(len(m['p']),z) if np.isscalar(z) else z; m['lod']=lod; PP.append(m)
    if r:
        P,q,uq,uv,W,d,_=veste(V,'outfit_'+ROUPA[r]); hid|=set(d.tolist()); Pr=veste(BASE,'outfit_'+ROUPA[r])[0]; z=zonas(r,q,uq,uv,Pr)
        for k in sorted(set(z)): add(malha(P,q[z==k],uq[z==k],uv,W),r,int(k))
        if s.get('baixo'):
            b_=s['baixo']; P2,q2,uq2,uv2,W2,_,_=veste(V,'outfit_'+ROUPA[b_]); z2=zonas(b_,q2,uq2,uv2,veste(BASE,'outfit_'+ROUPA[b_])[0]); m2=malha(P2,q2[z2==CAMISA],uq2[z2==CAMISA],uv2,W2); m2['p']=m2['p']-m2['n']*.10; add(m2,b_,CAMISA)
        if s.get('colete'): # colete por cima da roupa
            A_=malha(P,q[z==CAMISA],uq[z==CAMISA],uv,W); N=np.zeros_like(P); N[A_['src']]=A_['n']; Q=P+N*s.get('cesp',.13)
            il_=ilhas(q,uq,len(uv)); fk=np.zeros(len(q),bool)
            for i_ in set(il_):
                m_=il_==i_; c_=Pr[q[m_]].reshape(-1,3)
                if z[m_][0]==CAMISA and np.abs(c_[:,0]).max()<2.25 and c_[:,1].max()>5 and np.ptp(c_[:,1])>3: fk|=m_
            mm=malha(Q,q[fk],uq[fk],uv,W); 
            bi=malha(Q,q[fk][:,::-1],uq[fk][:,::-1],uv,W); bi['p']=bi['p']-0; add(mm,r,COLETE); add(bi,r,COLETE)
    if s.get('sapato'):
        k=s['sapato']; P,q,uq,uv,W,d,_=veste(V,'shoes_'+k); hid|=set(d.tolist()); o=Q4[SAP[k]]; add(malha(P,q,uq,uv*.5+o,W),'sap',SAPATO)
    H=np.zeros(len(V),bool); H[list(hid)]=1; k=(FQ.max(1)<NC)&~H[FQ].all(1)
    if s.get('nu') is None and r: k&=~((V[FQ][:,:,1].mean(1)<V[:NC,1].min()+3)&(s.get('sapato') is not None)&(V[FQ][:,:,1].mean(1)<-7))
    q=FQ[k];u=FU[k]; il=ilhas(q,u,len(UV)); uv=np.zeros((len(UV),2))
    for i in set(il):
        m=il==i; ids=np.unique(u[m]); w=UV[ids]; c=w.mean(0)
        if BASE[q[m]][:,:,1].min()>6.0 and BASE[q[m]][:,:,1].max()>8: t=np.stack([(w[:,0]-.64)/.356*.5,(w[:,1]-.145)/.675],1)
        elif .35<c[0]<.77 and c[1]<.2: t=np.stack([.5+(w[:,0]-.36)/.404*.5,(w[:,1]-.008)/.192*.4],1)
        else: t=np.stack([.5+w[:,0]*.5,.4+w[:,1]*.6],1)
        uv[ids]=t
    pele=s['pele']; add(malha(V,q,u,uv,WB),pele,PELE)
    if s.get('barba'):
        M=barba_mask(s['barba']); N=np.zeros_like(V); mm=malha(V,FQ[FQ.max(1)<NC],FU[FQ.max(1)<NC],UV,WB); N[mm['src']]=mm['n']; fk=(FQ.max(1)<NC)&(M[FQ].max(1)>.02)&~H[FQ].all(1)
        for e in ([.02,.05,.085] if s['barba']!='bigode' else [.02,.05]):
            e*=s.get('besp',1); Q=V+N*(e*np.clip(M*1.6,0.15,1))[:,None]; uvb=np.zeros((len(UV),2)); fq=FQ[fk]; fu=FU[fk]
            ux=np.arctan2(BASE[fq][:,:,0],BASE[fq][:,:,2]+.2)*.55; uvb[fu.ravel()]=np.stack([.5+(ux.ravel()%1*0+np.clip(ux.ravel()+.5,0,1))*.5,.02+.46*np.clip(M[fq].ravel()-e*.9,0.0,1)],1); add(malha(Q,fq,fu,uvb,WB),'misc',BARBA)
    # olhos, sobrancelhas, cilios (camada misc: quadrantes)
    if not s.get('semolho'):
        P,q,uq,uv,W,d,_=veste(V,'eyes_low-poly'); add(malha(P,q,uq,uv*.5+(0,.5),W),'misc',FIXO)
        P,q,uq,uv,W,d,_=veste(V,'eyebrows_'+s.get('sobr','eyebrow009' if not fem else 'eyebrow011')); add(malha(P,q,uq,uv*[.5,.25]+(.5,.75),W),'misc',CABELO)
        P,q,uq,uv,W,d,_=veste(V,'eyelashes_eyelashes0%d'%(2 if fem else 1)); add(malha(P,q,uq,uv*[.5,.25]+(.5,.5),W),'misc',FIXO,lod=0)
    if s.get('cabelo'):
        n=s['cabelo']; l,k=CAB[n]; P,q,uq,uv,W,d,_=veste(V,'hair_'+n); add(malha(P,q,uq,uv*.5+Q4[k],W),l,CABELO)
    # junta tudo
    n0=0; A=dict(p=[],n=[],uv=[],w=[],cam=[],z=[]); IX=[]; IX1=[]
    for m in PP:
        for a in('p','n','uv','w','z'): A[a].append(m[a])
        A['cam'].append(np.full(len(m['p']),m['cam'])); IX.append(m['i']+n0); n0+=len(m['p'])
    A={k:np.concatenate(v) for k,v in A.items()}; IX=np.concatenate(IX)
    # esqueleto: posicao no bind e rotacao que leva a pose zero (bracos caidos) ao bind
    J=dict(quadril=(cab(V,'upperleg01.L')+cab(V,'upperleg01.R'))/2,ventre=cab(V,'spine03'),peito=cab(V,'spine02'),cabeca=cab(V,'neck03'))
    R={k:np.array([0,0,0,1.]) for k in OS}
    for e,sd,t in(('E','L',1),('D','R',-1)):
        g=lambda b:cab(V,b+'.'+sd); J['ombro'+e]=g('clavicle'); J['braco'+e]=g('upperarm01'); J['ant'+e]=g('lowerarm01'); J['mao'+e]=g('wrist'); J['dedos'+e]=(g('finger2-1')+g('finger3-1')+g('finger4-1')+g('finger5-1'))/4; J['coxa'+e]=g('upperleg01'); J['canela'+e]=g('lowerleg01'); J['pe'+e]=g('foot')
        pt=(fim(V,'finger3-3.'+sd)+fim(V,'finger4-3.'+sd))/2
        lg=.05 if not s.get('largo') else s['largo']
        R['braco'+e]=ver((t*.11,-1,-.03),J['ant'+e]-J['braco'+e]); R['ant'+e]=ver((t*.02,-1,.10),J['mao'+e]-J['ant'+e]); R['mao'+e]=ver((-t*.03,-1,.12),J['dedos'+e]-J['mao'+e]); R['dedos'+e]=ver((-t*.12,-1,.10),pt-J['dedos'+e])
        sp=rot(inv(R['mao'+e]),g('finger5-1')-g('finger2-1')); th=np.arctan2(0,-1)-np.arctan2(sp[0],sp[2]); th=(th+np.pi)%(2*np.pi)-np.pi
        ry=lambda a:np.array([0,np.sin(a/2),0,np.cos(a/2)])
        R['mao'+e]=mul(R['mao'+e],ry(-th)); R['dedos'+e]=mul(R['dedos'+e],ry(-th)); R['ant'+e]=mul(R['ant'+e],ry(-th*.5))
        if e=='E': pass
        R['coxa'+e]=ver((t*.05,-1,.0),J['canela'+e]-J['coxa'+e]); R['canela'+e]=ver((t*.02,-1,-.05),J['pe'+e]-J['canela'+e])
        f=fim(V,'toe3-3.'+sd)-J['pe'+e]; R['pe'+e]=ver((t*.12*hy(f),f[1],hy(f)),f)
    PAI=dict(quadril=None,ventre='quadril',peito='ventre',cabeca='peito',ombroE='peito',bracoE='ombroE',antE='bracoE',maoE='antE',dedosE='maoE',ombroD='peito',bracoD='ombroD',antD='bracoD',maoD='antD',dedosD='maoD',coxaE='quadril',canelaE='coxaE',peE='canelaE',coxaD='quadril',canelaD='coxaD',peD='canelaD')
    # altura do quadril com os pes no chao na pose zero
    X0={} ; 
    def mundo(k):
        if k in X0: return X0[k]
        p=PAI[k]; X0[k]=J[k] if p is None else mundo(p)+rot(inv(R[p]),J[k]-J[p]); return X0[k]
    for k in OS: mundo(k)
    P0=np.zeros_like(A['p'])
    for k in OS: w=A['w'][:,I[k]]; mk=w>0; P0[mk]+=w[mk,None]*(X0[k]+np.array([0,0,0])+ (lambda D:rotv(inv(R[k]),D))(A['p'][mk]-J[k]))
    ymin=np.percentile(P0[:,1],.05); topo=P0[:,1].max()
    hv=V[:NC][(V[:NC,1]>junta(V,'eye.L____head')[1])]
    meta=dict(nome=nome,hq=float((X0['quadril'][1]-ymin)/10),alt=float((V[:NC,1].max()-J['quadril'][1])/10+(X0['quadril'][1]-ymin)/10),J={k:[float(x) for x in J[k]/10] for k in OS},R={k:[float(x) for x in R[k]] for k in OS},pai=PAI,ordem=OS,
        cab=[float(hv[:,1].max()/10),float(hv[:,0].max()/10),float(hv[:,2].min()/10),float(hv[:,2].max()/10),float(junta(V,'eye.L____head')[1]/10),float(junta(V,'eye.L____head')[2]/10),float(junta(V,'eye.L____head')[0]/10)],zonas=sorted(set(int(x) for x in A['z'])),tris=s.get('tris',9000),tris1=s.get('tris1',2200))
    print(nome,'alt',round(meta['alt'],2),'verts',len(A['p']),'tris',len(IX)); return meta,A,IX
def hy(f): return np.hypot(f[0],f[2])
def rotv(q,v): u=q[:3]; t=2*np.cross(u,v); return v+q[3]*t+np.cross(u,t)
def grava(pasta,lista):
    os.makedirs(pasta,exist_ok=True); M=[]
    for nome,s in lista.items():
        m,A,IX=modelo(nome,s); w=A['w']; o=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,o,1); ww/=ww.sum(1,keepdims=True)
        n=len(w); f=open(f'{pasta}/{nome}.bin','wb'); f.write(struct.pack('<II',n,len(IX)))
        f.write((A['p']/10).astype('<f4').tobytes()); f.write(A['n'].astype('<f4').tobytes()); f.write(A['uv'].astype('<f4').tobytes()); f.write(ww.astype('<f4').tobytes()); f.write(o.astype('u1').tobytes()); f.write(np.stack([A['z'],A['cam']],1).astype('u1').tobytes().ljust(((n*2+3)//4)*4,b'\0')); f.write(IX.astype('<u4').tobytes()); f.close(); M.append(m)
    json.dump(M,open(pasta+'/meta.json','w'))

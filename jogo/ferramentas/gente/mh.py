import gzip,json,struct,numpy as np,itertools,os
A=os.environ.get('MH','/tmp/claude-0/s/559877505853/scratchpad/npm/x/ara/package/assets')+'/'
def L(f):
    b=gzip.decompress(open(A+f,'rb').read()); n=struct.unpack('<I',b[4:8])[0]; d=json.loads(b[8:8+n]); o=8+n
    T=dict(Uint32Array='<u4',Uint16Array='<u2',Uint8Array='u1',Float32Array='<f4'); return d['meta'],{a['name']:np.frombuffer(b,T[a['type']],a['length'],o+a['offset']).copy() for a in d['arrays']}
bm,ba=L('base.pack'); tm,ta=L('targets.pack'); BASE=ba['positions'].reshape(-1,3).astype(np.float64)
def alvo(n): # indices e deslocamentos guardados como diferencas acumuladas (int16)
    o,c,s=tm['targets'][n]; g=lambda a,b:np.cumsum(ta[a][o:o+c].astype(np.int64)|(ta[b][o:o+c].astype(np.int64)<<8)).astype(np.uint16).astype(np.int16)*s
    return np.cumsum(ta['idx'][o:o+c].astype(np.int64))&65535,np.stack([g('xlo','xhi'),g('ylo','yhi'),g('zlo','zhi')],1)
def tri(v,lo,md,hi): return {lo:max(0,1-2*v),md:1-abs(2*v-1),hi:max(0,2*v-1)}
def corpo(sexo='male',idade=.5,musc=.5,peso=.5,alt=.5,prop=.5,raca=(1,0,0),extra={}):
    # idade: .19 crianca, .5 jovem, 1 velho
    ag={'child':max(0,(.5-idade)/.3125),'young':0,'old':max(0,2*idade-1)}; ag['young']=1-ag['child']-ag['old']
    W={}
    def ad(n,w):
        if w>1e-4 and n in tm['targets']: W[n]=W.get(n,0)+w
    r=dict(zip(('caucasian','african','asian'),raca)); M=tri(musc,'minmuscle','averagemuscle','maxmuscle'); P=tri(peso,'minweight','averageweight','maxweight')
    HT={'maxheight':max(0,2*alt-1),'minheight':max(0,1-2*alt)}; PR={'idealproportions':max(0,2*prop-1),'uncommonproportions':max(0,1-2*prop)}
    for a,wa in ag.items():
        for k,w in r.items(): ad(f'macrodetails/{k}-{sexo}-{a}',w*wa)
        for (m,wm),(p,wp) in itertools.product(M.items(),P.items()):
            ad(f'macrodetails/universal-{sexo}-{a}-{m}-{p}',wa*wm*wp)
            for h,wh in HT.items(): ad(f'macrodetails/height/{sexo}-{a}-{m}-{p}-{h}',wa*wm*wp*wh)
            for h,wh in PR.items(): ad(f'macrodetails/proportions/{sexo}-{a}-{m}-{p}-{h}',wa*wm*wp*wh)
    for n,w in extra.items():
        assert n in tm['targets'],n; ad(n,w)
    V=BASE.copy()
    for n,w in W.items(): i,d=alvo(n); V[i]+=d*w
    return V
def junta(V,n): return V[bm['joints'][n]].mean(0)
def cab(V,b): return junta(V,b+'____head')
def fim(V,b): return junta(V,b+'____tail')
# ---- pesos: 160 ossos do MakeHuman -> 21 do jogo
OS=['quadril','peito','cabeca','bracoE','antE','bracoD','antD','coxaE','canelaE','coxaD','canelaD','maoE','maoD','peE','peD','ventre','ombroE','ombroD','dedosE','dedosD']
I={n:i for i,n in enumerate(OS)}
def mapa(b):
    s='E' if b.endswith('.L') else 'D'; n=b.split('.')[0]
    if n in('root','pelvis','spine05'): return {'quadril':1}
    if n=='spine04': return {'quadril':.4,'ventre':.6}
    if n=='spine03': return {'ventre':1}
    if n in('spine02','spine01','breast'): return {'peito':1}
    if n=='clavicle': return {'peito':.45,'ombro'+s:.55}
    if n=='shoulder01': return {'ombro'+s:1}
    if n=='neck01': return {'peito':.65,'cabeca':.35}
    if n=='neck02': return {'peito':.35,'cabeca':.65}
    if n.startswith('upperarm'): return {'braco'+s:1}
    if n.startswith('lowerarm'): return {'ant'+s:1}
    if n=='wrist' or n.startswith('metacarpal') or n.startswith('finger1'): return {'mao'+s:1}
    if n.startswith('finger'): return {'dedos'+s:1}
    if n.startswith('upperleg'): return {'coxa'+s:1}
    if n.startswith('lowerleg'): return {'canela'+s:1}
    if n=='foot' or n.startswith('toe'): return {'pe'+s:1}
    return {'cabeca':1}
NB=len(bm['bones']); MP=np.zeros((NB,len(OS)))
for i,b in enumerate(bm['bones']):
    for k,w in mapa(b['name']).items(): MP[i,I[k]]=w
WMH=np.zeros((len(BASE),NB)); 
for v in range(len(BASE)):
    a,b=ba['wOff'][v:v+2]; WMH[v,ba['wBone'][a:b]]=ba['wVal'][a:b]
WB=WMH@MP
FQ=ba['faceVerts'].reshape(-1,4); FU=ba['faceUVs'].reshape(-1,4); UV=ba['uvs'].reshape(-1,2)
NC=13380
def malha(P,q,uq,uv,W):
    """quads (P,uv separados) -> vertices unicos + triangulos + normais suaves"""
    t=np.concatenate([q[:,[0,1,2]],q[:,[0,2,3]]]); u=np.concatenate([uq[:,[0,1,2]],uq[:,[0,2,3]]])
    ok=(t[:,0]!=t[:,1])&(t[:,1]!=t[:,2])&(t[:,0]!=t[:,2]); t=t[ok];u=u[ok]
    e=np.cross(P[t[:,1]]-P[t[:,0]],P[t[:,2]]-P[t[:,0]]); N=np.zeros_like(P)
    for k in range(3): np.add.at(N,t[:,k],e)
    N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
    c=t.ravel().astype(np.int64)*1000000+u.ravel(); q2,inv=np.unique(c,return_inverse=True); vi=q2//1000000; ui=q2%1000000
    return dict(p=P[vi],n=N[vi],uv=uv[ui],w=W[vi],i=inv.reshape(-1,3),src=vi)
_px={}
def proxy(f):
    if f not in _px: _px[f]=L('proxies/'+f+'.pack')
    return _px[f]
def veste(V,f):
    m,a=proxy(f); r=a['refs'].reshape(-1,3); w=a['weights'].reshape(-1,3); o=a['offsets'].reshape(-1,3); s=np.array([1. if e is None else abs(V[e[0]][k]-V[e[1]][k])/e[2] for k,e in enumerate(m['scale'])])
    P=(V[r]*w[:,:,None]).sum(1)+o*s; W=(WB[r]*np.clip(w,0,None)[:,:,None]).sum(1); W/=W.sum(1,keepdims=True)
    fs=a['faceSizes']; fv=a['faceVerts']; fu=a.get('faceUVs',fv); uv=a['uvs'].reshape(-1,2)
    if len(fv)==len(fs)*4: q=fv.reshape(-1,4);uq=fu.reshape(-1,4)
    else:
        q=[];uq=[];k=0
        for n in map(int,fs): x=list(fv[k:k+n]);y=list(fu[k:k+n]);k+=n; q.append((x+[x[-1]])[:4]);uq.append((y+[y[-1]])[:4])
        q=np.array(q);uq=np.array(uq)
    return P,q.astype(np.int64),uq.astype(np.int64),uv,W,a.get('deleteVerts',np.zeros(0,int)),m

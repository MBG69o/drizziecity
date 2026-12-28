"""Mao esquerda organica (voxel remesh), pose relaxada como base e pose de pegada como shape key; a direita e o espelho.
Referencial da mao: punho na origem, dedos em +Y, palma para -Z, polegar em +X (mao esquerda)."""
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from lib import *
import numpy as np
FING=dict(index=((.030,.092,0),(.042,.026,.021),.0092),middle=((.010,.097,.001),(.046,.029,.022),.0095),ring=((-.011,.093,0),(.042,.027,.021),.0090),pinky=((-.030,.083,-.003),(.033,.020,.019),.0078))
FAN=dict(index=-.07,middle=0,ring=.05,pinky=.13)
THUMB=[Vector((.020,.020,-.008)),Vector((.047,.052,-.015)),Vector((.063,.081,-.019)),Vector((.071,.106,-.020))]
GRIP=dict(index=(30,76,52),middle=(32,78,54),ring=(33,80,54),pinky=(36,82,55))
RELAX=dict(index=(12,18,10),middle=(15,22,12),ring=(18,25,14),pinky=(21,27,15))
def chains():
    C={}
    for k,(p,l,r) in FING.items():
        d=Vector((math.sin(-FAN[k])*1.,math.cos(FAN[k]),0)); q=[Vector(p)]
        for x in l: q.append(q[-1]+d*x)
        C[k]=(q,r)
    C['thumb']=(THUMB,.0112); return C
def rot(p,o,ax,a): return o+Matrix.Rotation(a,3,ax)@(p-o)
def fk(C,k,ang,pts,seg):
    """dobra os pontos (seg=indice fracionario do osso, 0=palma) pela cadeia"""
    q=[v.copy() for v in C[k][0]]
    if k=='thumb': axes=[Vector((0,0,1)),Vector((0,0,1)),Vector((0,0,1))]
    else: d=(q[1]-q[0]).normalized(); axes=[d.cross(Vector((0,0,1))).normalized()]*3
    out=[]
    for p,s in zip(pts,seg):
        acc=Vector((0,0,0)); 
        for w,n in s:
            v=p.copy()
            for j in range(n-1,-1,-1): v=rot(v,q[j],axes[j],-ang[j])
            acc+=v*w
        out.append(acc)
    return out
def build_mesh(vox,faces):
    C=chains(); o=[]
    def T(p,r,n=14): o.append(tube(p,r,'skin',n))
    for k,(q,r) in C.items():
        if k=='thumb': d=(q[3]-q[2]).normalized(); T([q[0]-Vector((0,.008,0)),q[0],q[0].lerp(q[1],.5),q[1],q[1].lerp(q[2],.5),q[2],q[2].lerp(q[3],.45),q[3]-d*.004,q[3]+d*.002,q[3]+d*.0055],[.008,.0155,.0165,.0132,.0112,.0118,.0112,.0092,.0068,.002]); continue
        d=(q[1]-q[0]).normalized(); T([q[0]-d*.012,q[0],q[0].lerp(q[1],.5),q[1],q[1].lerp(q[2],.5),q[2],q[2].lerp(q[3],.5),q[3]-d*.004,q[3]+d*.001,q[3]+d*.004],[r*1.12,r*1.16,r*1.0,r*1.06,r*.93,r*.96,r*.9,r*.74,r*.52,r*.12])
        a=Vector((q[0].x*.55,.004,-.001)); T([a,a.lerp(q[0],.5)+Vector((0,0,.003)),q[0]],[.0125,.0135,r*1.18])
    # palma: eminencias tenar e hipotenar + punho
    def ell(c,s): bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=20,v_segments=12,radius=1); bmesh.ops.scale(bm,vec=Vector(s),verts=bm.verts); bmesh.ops.translate(bm,vec=Vector(c),verts=bm.verts); o.append(obj(bm,'e','skin'))
    ell((0,.055,-.003),(.040,.050,.0135)); ell((.024,.036,-.012),(.017,.031,.013)); ell((-.026,.040,-.010),(.014,.036,.012)); ell((0,.082,-.004),(.039,.018,.0115))
    w=tube([(0,-.075,0),(0,-.05,0),(0,-.02,0),(0,.004,0),(0,.03,0),(0,.052,0),(0,.066,0)],[.0285,.0275,.0262,.027,.025,.017,.006],'skin',22); w.data.transform(Matrix.Scale(.72,4,(0,0,1))); o.append(w)
    bpy.ops.object.select_all(action='DESELECT'); [x.select_set(True) for x in o]; bpy.context.view_layer.objects.active=o[0]; bpy.ops.object.join(); h=bpy.context.view_layer.objects.active
    m=h.modifiers.new('r','REMESH'); m.mode='VOXEL'; m.voxel_size=vox; m=h.modifiers.new('s','SMOOTH'); m.factor=.5; m.iterations=max(3,int(9*.0016/vox)); apply(h); n=sum(len(p.vertices)-2 for p in h.data.polygons); m=h.modifiers.new('d','DECIMATE'); m.ratio=min(1,faces/n); apply(h); h.data.materials.clear(); h.data.materials.append(mat('skin')); 
    for p in h.data.polygons: p.material_index=0
    return h,C
def weights(C,pts):
    R=[]; T=[]
    for p in pts:
        best=None
        for k,(q,r) in C.items():
            for i in range(3):
                a,b=q[i],q[i+1]; d=b-a; t=max(-.3 if i==0 else 0,min(1 if i<2 else 1.4,(p-a).dot(d)/d.dot(d))); dist=(p-(a+d*t)).length/r
                if best is None or dist<best[0]: best=(dist,k,i,t*d.length,d.length)
        _,k,i,s,l=best; e=.007
        # mistura suave em torno de cada junta
        w={i+1:1.}
        if s<e: f=.5+.5*max(-1,min(1,s/e)); w={i+1:f,i:1-f}
        elif i<2 and l-s<e: f=.5+.5*(l-s)/e; w={i+1:f,i+2:1-f}
        if p.y<(.05 if k!='thumb' else .012): w={0:1.}
        R.append(k); T.append([(v,n) for n,v in w.items() if v>0])
    return R,T
def pose(C,pts,R,T,P,th):
    out=[None]*len(pts)
    for k in C:
        ix=[i for i in range(len(pts)) if R[i]==k]; an=[math.radians(a) for a in (th if k=='thumb' else P[k])]; r=fk(C,k,an,[pts[i] for i in ix],[T[i] for i in ix])
        if k=='thumb': pass
        for i,v in zip(ix,r): out[i]=v
    return out
def nails(C):
    o=[]
    for k,(q,r) in C.items():
        d=(q[3]-q[2]).normalized(); up=Vector((0,0,1)) if k!='thumb' else Vector((-.25,.05,1)).normalized(); s=d.cross(up).normalized(); up=s.cross(d); rr=r*(.86 if k!='thumb' else .92); c=q[3]-d*.0045+up*(rr*.80)
        bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=12,v_segments=8,radius=1); M=Matrix.Translation(c)@Matrix((s,d,up)).transposed().to_4x4()@Matrix.Diagonal((rr*.72,.0068,rr*.23,1)); bm.transform(M); n=obj(bm,'n','nail'); n['k']=k; o.append(n)
    return o
def hand(vox=.0016,faces=5200,full=True):
    h,C=build_mesh(vox,faces); parts=[h]; info=[]
    pts=[v.co.copy() for v in h.data.vertices]; R,T=weights(C,pts); info=[(pts,R,T)]
    if full:
        for n in nails(C): p=[v.co.copy() for v in n.data.vertices]; info.append((p,[n['k']]*len(p),[[(1.,3)]]*len(p))); parts.append(n)
        # relogio de pulso
        r=lambda:[Vector((math.cos(a)*.0302,-.048,math.sin(a)*.0222)) for a in [2*math.pi*i/28 for i in range(28)]]
        for y in(-.004,0,.004): t=tube([p+Vector((0,y,0)) for p in r()],.0035,'black',8,closed=True); parts.append(t); info.append(([v.co.copy() for v in t.data.vertices],None,None))
        for z,rr,hh,m in((.0245,.0175,.008,'chrome'),(.0288,.0145,.001,'paint2')): t=cyl((0,-.048,z),rr,hh,m,'Z',24); parts.append(t); info.append(([v.co.copy() for v in t.data.vertices],None,None))
    rel=[];gr=[]
    for p,R,T in info:
        if R is None: rel+=p; gr+=p; continue
        rel+=pose(C,p,R,T,RELAX,(6,8,6)); g=pose(C,p,R,T,GRIP,(20,26,22)); 
        # polegar desce ate encostar no aro
        gr+=[v+Vector((0,0,-.010*max(0,min(1,(v.x-.03)/.03)))) if R[i]=='thumb' else v for i,v in enumerate(g)]
    # suaviza a deformacao no dorso e na base dos dedos
    n=len(info[0][0]); nb=[[] for _ in range(n)]
    for e in h.data.edges: a,b=e.vertices; nb[a].append(b); nb[b].append(a)
    P0=info[0][0]; kw=[max(0,min(1,((.100 if R0!='thumb' else .070)-p.y)/.012)) for p,R0 in zip(P0,info[0][1])]
    for arr in(rel,gr):
        d=[arr[i]-P0[i] for i in range(n)]
        for _ in range(14): d=[d[i].lerp(sum((d[j] for j in nb[i]),Vector())/len(nb[i]),kw[i]*.7) if nb[i] and kw[i]>0 else d[i] for i in range(n)]
        for i in range(n): arr[i]=P0[i]+d[i]
    return parts,rel,gr
def finish(parts,rel,gr,name,grip=True):
    for o in parts: boxuv(o)
    bpy.ops.object.select_all(action='DESELECT'); [x.select_set(True) for x in parts]; bpy.context.view_layer.objects.active=parts[0]; bpy.ops.object.join(); o=bpy.context.view_layer.objects.active; o.name=name; o.data.name=name
    assert len(o.data.vertices)==len(rel)
    for v,c in zip(o.data.vertices,rel): v.co=c
    for p in o.data.polygons: p.use_smooth=True
    if grip:
        o.shape_key_add(name='Basis'); k=o.shape_key_add(name='grip')
        for i,c in enumerate(gr): k.data[i].co=c
    return o
if __name__=='__main__':
    OUT=sys.argv[1]; reset(); L=finish(*hand(),'HandL'); R=L.copy(); R.data=L.data.copy(); bpy.context.scene.collection.objects.link(R); R.name='HandR'; R.data.name='HandR'; R.data.transform(Matrix.Scale(-1,4,(1,0,0)),shape_keys=True); R.data.flip_normals()
    bpy.ops.export_scene.gltf(filepath=OUT+'/hands.glb',export_format='GLB',export_yup=True,export_animations=False,export_morph=True,export_morph_normal=True); print(len(L.data.vertices),'verts')

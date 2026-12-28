import bpy, bmesh, math, json, sys, os
from mathutils import Vector, Matrix
from shapely.geometry import Polygon
COL={'paint':(.8,.05,.03,1),'paint2':(.9,.9,.9,1),'chrome':(.9,.9,.92,1),'metal':(.45,.46,.48,1),'black':(.02,.02,.022,1),'rubber':(.015,.015,.015,1),'glass':(.1,.13,.14,.3),'interior':(.12,.11,.1,1),'fabric':(.2,.17,.14,1),'head':(1,1,.95,1),'tail':(.6,.01,.01,1),'blink_l':(1,.4,0,1),'blink_r':(1,.4,0,1),'marker':(1,.5,.05,1),'cluster':(0,0,0,1),'plate':(.9,.9,.9,1),'reverse':(.9,.9,.9,1),'wood':(.45,.28,.16,1),'tarp':(.1,.25,.18,1),'skin':(.55,.36,.26,1),'nail':(.75,.55,.48,1)}
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
def mat(n):
    m=bpy.data.materials.get(n)
    if not m:
        m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes.get('Principled BSDF'); c=COL.get(n,(.6,.6,.6,1)); b.inputs['Base Color'].default_value=c
        b.inputs['Metallic'].default_value=1. if n in('chrome','metal') else 0.; b.inputs['Roughness'].default_value={'chrome':.12,'metal':.45,'paint':.3,'glass':.05}.get(n,.7)
        if n=='glass': b.inputs['Alpha'].default_value=.3
    return m
def obj(bm,name,m,bev=0,seg=3,ang=35):
    me=bpy.data.meshes.new(name); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free(); o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat(m))
    if bev: b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=seg; b.limit_method='ANGLE'; b.angle_limit=math.radians(ang); b.use_clamp_overlap=True; apply(o)
    return o
def apply(o):
    dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data=me
def box(c,s,m='black',bev=.012,seg=2,rot=None,name='box'):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.scale(bm,vec=Vector(s),verts=bm.verts)
    M=Matrix.Translation(Vector(c)); 
    if rot: M=M@Matrix.Rotation(rot[1],4,rot[0])
    o=obj(bm,name,m,min(bev,min(s)*.45),seg); o.data.transform(M); return o
def cyl(c,r,h,m='metal',axis='Z',n=20,r2=None,bev=0,name='cyl'):
    bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=n,radius1=r,radius2=r if r2 is None else r2,depth=h)
    o=obj(bm,name,m,bev,2,50); R={'Z':Matrix(),'X':Matrix.Rotation(math.pi/2,4,'Y'),'Y':Matrix.Rotation(math.pi/2,4,'X')}[axis]; o.data.transform(Matrix.Translation(Vector(c))@R); return o
def prism(prof,w,m='paint',top=1.,bev=0,seg=4,x=0.,front=1.,name='prism',ang=25):
    """perfil (y,z) extrudado em x; top=estreitamento no topo; front=estreitamento na frente"""
    zs=[p[1] for p in prof]; z0,z1=min(zs),max(zs); ys=[p[0] for p in prof]; y0,y1=min(ys),max(ys); bm=bmesh.new(); L=[];R=[]
    for y,z in prof:
        k=(1+(top-1)*(z-z0)/(z1-z0+1e-9))*(1+(front-1)*(y-y0)/(y1-y0+1e-9)); L.append(bm.verts.new((x-w/2*k,y,z))); R.append(bm.verts.new((x+w/2*k,y,z)))
    n=len(prof); bm.faces.new(L); bm.faces.new(R[::-1])
    for i in range(n): bm.faces.new((L[i],R[i],R[(i+1)%n],L[(i+1)%n]))
    return obj(bm,name,m,bev,seg,ang)
def inset(prof,d):
    p=Polygon(prof).buffer(-d,join_style=2); return [tuple(q) for q in list(p.exterior.coords)[:-1]]
def boolean(a,b,op='DIFFERENCE',keep=False):
    d=a.modifiers.new('x','BOOLEAN'); d.operation=op; d.object=b; d.solver='EXACT'; apply(a)
    if not keep: bpy.data.objects.remove(b)
    return a
def copy(o):
    c=o.copy(); c.data=o.data.copy(); bpy.context.scene.collection.objects.link(c); return c
def lathe(prof,m,n=40,axis='X',c=(0,0,0),mats=None,name='lathe'):
    """prof: lista (r,t[,mat]) fechada em torno do eixo"""
    bm=bmesh.new(); rings=[]
    for p in prof:
        rings.append([bm.verts.new({'X':(p[1],p[0]*math.cos(a),p[0]*math.sin(a)),'Z':(p[0]*math.cos(a),p[0]*math.sin(a),p[1]),'Y':(p[0]*math.cos(a),p[1],p[0]*math.sin(a))}[axis]) for a in [2*math.pi*i/n for i in range(n)]] if p[0]>1e-4 else [bm.verts.new({'X':(p[1],0,0),'Z':(0,0,p[1]),'Y':(0,p[1],0)}[axis])])
    ml=[m]+[x for x in dict.fromkeys(p[2] for p in prof if len(p)>2) if x!=m]
    for a,b,p in zip(rings[:-1],rings[1:],prof[:-1]):
        for i in range(n):
            q=[a[i%len(a)],a[(i+1)%len(a)],b[(i+1)%len(b)],b[i%len(b)]]; q=list(dict.fromkeys(q))
            if len(q)>2: f=bm.faces.new(q); f.material_index=ml.index(p[2]) if len(p)>2 else 0
    o=obj(bm,name,m); [o.data.materials.append(mat(x)) for x in ml[1:]]; o.data.transform(Matrix.Translation(Vector(c))); return o
def tube(pts,r,m='metal',n=10,name='tube',closed=False):
    pts=[Vector(p) for p in pts]; bm=bmesh.new(); rings=[]; N=len(pts); up=None
    for i,p in enumerate(pts):
        t=((pts[(i+1)%N]-pts[i-1]) if closed else (pts[min(i+1,N-1)]-pts[max(i-1,0)])).normalized()
        u=t.orthogonal().normalized() if up is None else (up-t*up.dot(t)).normalized(); up=u; v=t.cross(u); rr=r[i] if isinstance(r,(list,tuple)) else r
        rings.append([bm.verts.new(p+(u*math.cos(a)+v*math.sin(a))*rr) for a in [2*math.pi*k/n for k in range(n)]])
    for i in range(N if closed else N-1):
        a,b=rings[i],rings[(i+1)%N]; s=0
        if closed and i==N-1: s=min(range(n),key=lambda q:(a[0].co-b[q].co).length)
        for k in range(n): bm.faces.new((a[k],a[(k+1)%n],b[(k+1+s)%n],b[(k+s)%n]))
    if not closed: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    return obj(bm,name,m)
def quad(p,m,uv=((0,0),(1,0),(1,1),(0,1)),name='quad'):
    me=bpy.data.meshes.new(name); me.from_pydata(p,[],[(0,1,2,3)]); l=me.uv_layers.new(name='UVMap'); [setattr(l.data[i],'uv',uv[i]) for i in range(4)]; me.materials.append(mat(m)); o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); o['uv']=1; return o
def boxuv(o,s=1.):
    if o.get('uv'): return
    me=o.data; l=me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap'); me.uv_layers.active=l
    for p in me.polygons:
        n=p.normal; a=max(range(3),key=lambda i:abs(n[i]))
        for li in p.loop_indices:
            v=me.vertices[me.loops[li].vertex_index].co; l.data[li].uv=((v.y,v.z),(v.x,v.z),(v.x,v.y))[a]; l.data[li].uv*=s
def mirror(o):
    c=copy(o); c.data.transform(Matrix.Scale(-1,4,(1,0,0))); c.data.flip_normals(); return c
def join(objs,name,origin=(0,0,0),smooth=35):
    objs=[o for o in objs if o is not None and len(o.data.polygons)]
    for o in objs: boxuv(o)
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]; bpy.context.view_layer.objects.active=objs[0]
    if len(objs)>1: bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active; o.name=name; o.data.name=name; o.data.transform(Matrix.Translation(-Vector(origin))); o.location=origin
    if smooth: bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth))
    # remove slots repetidos
    return o
def export(path,anim=False,vc=False):
    bpy.ops.export_scene.gltf(filepath=path,export_format='GLB',export_apply=False,export_yup=True,export_animations=anim,export_vertex_color='ACTIVE' if vc else 'NONE',export_all_vertex_colors=False)
    n=sum(len(p.vertices)-2 for o in bpy.data.objects if o.type=='MESH' for p in o.data.polygons); print(os.path.basename(path),n,'tris')

import sys,os; sys.path.insert(0,os.path.dirname(__file__)); from lib import *
OUT=sys.argv[1]; WHICH=sys.argv[2]
SP=dict(
 jacare=dict(n='Jacaré 111',pais='BR',kind='bonnet',style='round',roof=2.95,cabL=1.75,hood=1.75,hw=1.5,hz=1.95,axF=.35,axR=[-3.5],color=(.85,.28,.04),visor=1,stack=0,round=.13),
 muricoca=dict(n='Muriçoca 1113',pais='BR',kind='bonnet',style='round',roof=2.7,cabL=1.6,hood=1.15,hw=1.62,hz=1.78,axF=.15,axR=[-3.3],color=(.08,.25,.55),visor=0,stack=0,round=.2),
 constelar=dict(n='Constelar 24-280',pais='BR',kind='cabover',roof=3.15,cabL=2.05,slope=.32,axF=-1.35,axR=[-4.7,-5.95],color=(.9,.9,.92),visor=1,round=.12,grille='bar',defl=1),
 big379=dict(n='Estradeiro 379',pais='US',kind='bonnet',style='square',roof=2.95,cabL=1.6,sleeper=1.5,hood=2.3,hw=1.35,hz=2.12,axF=1.15,axR=[-4.6,-5.95],color=(.32,.02,.05),visor=1,stack=2,round=.07),
 cascata=dict(n='Cascata Aero',pais='US',kind='bonnet',style='aero',roof=3.0,cabL=1.6,sleeper=1.6,hood=1.75,hw=1.9,hz=1.95,axF=.55,axR=[-4.6,-5.95],color=(.05,.2,.42),visor=0,stack=0,round=.16,high=3.85),
 nordico=dict(n='Nórdico FX 540',pais='EU',kind='cabover',roof=3.75,cabL=2.3,slope=.38,axF=-1.4,axR=[-4.75,-6.05],color=(.04,.3,.32),visor=1,round=.15,grille='diag',defl=1),
 grifo=dict(n='Grifo V8 660',pais='EU',kind='cabover',roof=3.8,cabL=2.3,slope=.26,axF=-1.4,axR=[-4.75,-6.05],color=(.75,.03,.03),visor=1,round=.13,grille='slats',defl=1),
 estrela=dict(n='Estrela MX 480',pais='EU',kind='cabover',roof=3.65,cabL=2.3,slope=.3,axF=-1.4,axR=[-4.9],color=(.62,.64,.67),visor=0,round=.18,grille='mesh',defl=1))
WR=.52
def idx1(o):
    o.data.materials.clear(); o.data.materials.append(mat('paint')); o.data.materials.append(mat('interior'))
    for p in o.data.polygons: p.material_index=1
    return o
def wheel(front,name,chrome):
    rim='chrome' if chrome else 'metal'; w=.3; o=[]
    def tire(x): 
        p=[(.30,-.12),(.33,-.14),(.42,-.152),(.49,-.145),(.515,-.125),(.52,-.09),(.52,-.072),(.505,-.07),(.505,-.056),(.52,-.054),(.52,-.01),(.505,-.008),(.505,.008),(.52,.01),(.52,.054),(.505,.056),(.505,.07),(.52,.072),(.52,.09),(.515,.125),(.49,.145),(.42,.152),(.33,.14),(.30,.12)]; return lathe(p,'rubber',44,c=(x,0,0))
    # lado de fora = +X
    if front:
        o+=[tire(0),lathe([(.30,-.12),(.305,.13),(.29,.135),(.27,.10),(.20,.115),(.17,.15),(.10,.16),(.09,.20),(.0,.205)],rim,44)]
        xh=.108
    else:
        o+=[tire(.0),tire(-.34),lathe([(.30,-.46),(.305,.13),(.29,.135),(.27,.02),(.24,-.03),(.18,-.04),(.15,.0),(.12,.09),(.0,.10)],rim,44)]; xh=-.03
    o.append(lathe([(0,-.12 if front else -.46),(.29,-.12 if front else -.46)],'black',24))
    for i in range(10):
        a=2*math.pi*i/10; o.append(cyl((xh+.004,.235*math.cos(a),.235*math.sin(a)),.03,.012,'black','X',12)); a+=.314; o.append(cyl(((.14 if front else -.01),.155*math.cos(a),.155*math.sin(a)),.013,.05,'chrome','X',6))
    return join(o,name)
def lampbox(c,s,m='head',bez='chrome'):
    x,y,z=c; return [box((x,y,z),(s[0]+.05,s[1],s[2]+.05),bez,.02),box((x,y+.02,z),s,m,.025,3)]
def build(k,s):
    reset(); W=2.5; r=s['round']; body=[]; chrome=s['pais']=='US' or k=='jacare'; meta=dict(name=s['n'],pais=s['pais'],kind=s['kind'],color=s['color'],r=WR,axF=s['axF'],axR=s['axR'],trackF=1.02,trackR=1.06)
    if s['kind']=='cabover':
        L=s['cabL']; z0=1.0; H=s['roof']; sl=s['slope']; zw=2.0; fy=0
        prof=[(-L,z0),(fy,z0),(fy+.02,zw-.1),(fy-sl*(H-.55-zw)/(H-zw),H-.55 if H>3.4 else H-.35),(fy-sl-.22,H),(-L,H)]; W=2.48; top=.93
        w0,w1=zw+.0,min(zw+.98,H-.5); seat=(-.62,-.82,2.14); dash_y=-.42; dz=1.0
    else:
        L=s['cabL']; z0=1.0; H=s['roof']; zw=s['hz']+.02; prof=[(-L,z0),(0,z0),(0,zw-.02),(-.34,H-.12),(-.52,H),(-L,H)]; W=2.16; top=.9; w0,w1=zw+.03,H-.2; seat=(-.5,-.95,1.92); dash_y=-.3; dz=.85
        if k=='cascata': W=2.4
    off=0.
    P=lambda d:prism(inset(prof,d) if d else prof,W-2*d,'paint',top,max(.02,r-d*.6),4)
    shell=P(0); inn=P(.07); shell.data.materials.append(mat('interior')); idx1(inn)
    thin=P(.022); t2=P(.034); boolean(thin,t2); thin.data.materials.clear(); thin.data.materials.append(mat('glass'))
    boolean(shell,inn)
    # recortes: parabrisa, janelas, portas
    wcut=idx1(box((0,.2,(w0+w1)/2),(W*top-.26,1.3,w1-w0),'interior',.07,4)); 
    yA=-.36 if s['kind']=='cabover' else -.42; yB=-1.32 if s['kind']=='cabover' else -1.28; dA=yA+.16; dB=yB-.08; ws=w0-.1 if s['kind']=='cabover' else w0-.12
    side=prism([(yB,w1-.02),(yA-(.16 if s['kind']=='cabover' else .22),w1-.02),(yA+.05,ws+.1),(yA+.05,ws),(yB,ws)],4,'interior',1,.05,3); idx1(side)
    dp=[(dB,z0-.05),(dA,z0-.05),(dA,ws+.1),(dA-.2,w1+.07),(dB,w1+.07)]
    def dcut(d,sg): return idx1(prism(inset(dp,d) if d else dp,1.2,'black',1,.05 if d==0 else .045,3,x=sg*(W/2)))
    doors={}
    for sg,nm in((-1,'DoorL'),(1,'DoorR')):
        d=copy(shell); boolean(d,dcut(.008,sg),'INTERSECT'); boolean(d,side,keep=True); g=copy(thin); boolean(g,side,'INTERSECT',True); boolean(g,dcut(.008,sg),'INTERSECT')
        xh=sg*W/2*.985; ex=[d,g,box((xh+sg*.03,dB+.14,ws-.17),(.05,.17,.045),'chrome' if chrome else 'black',.015),box((xh-sg*.11,(dA+dB)/2,ws-.25),(.06,.8,.4),'interior',.03),box((xh-sg*.16,(dA+dB)/2-.1,ws-.16),(.06,.3,.05),'black',.02)]
        # retrovisor preso a porta
        if s['kind']=='cabover' or k=='cascata':
            my=dA+.12; mx=sg*(W/2+.22); ex+=[box((mx,my,ws+.55),(.24,.11,.5),'paint' if k!='constelar' else 'black',.05,4),box((mx,my,ws+.2),(.22,.1,.17),'black',.04,3),tube([(sg*(W/2-.06),my-.05,ws+.12),(mx,my,ws+.12),(mx,my,ws+.85),(sg*(W/2-.08),my-.08,ws+.85)],.016,'black',8)]
            yq=my-.058; ex+=[quad([(mx-.1,yq,ws+.33),(mx+.1,yq,ws+.33),(mx+.1,yq,ws+.77),(mx-.1,yq,ws+.77)],'chrome')]
        else:
            my=dA+.05; mx=sg*(W/2+.26); ex+=[box((mx,my,ws+.5),(.2,.05,.42),'chrome',.03,3),tube([(sg*(W/2-.05),my-.05,ws+.1),(mx,my,ws+.2),(mx,my,ws+.8),(sg*(W/2-.12),my-.1,ws+.72)],.013,'chrome',8)]; yq=my-.03; ex+=[quad([(mx-.09,yq,ws+.31),(mx+.09,yq,ws+.31),(mx+.09,yq,ws+.69),(mx-.09,yq,ws+.69)],'chrome')]
        doors[nm]=(ex,(sg*W/2,dA,z0)); boolean(shell,dcut(0,sg))
    boolean(shell,side,keep=True); boolean(shell,wcut,keep=True); boolean(thin,wcut,'INTERSECT'); bpy.data.objects.remove(side); body+=[shell,thin]
    for o in(shell,):
        for i,m in enumerate(o.data.materials):
            if m and m.name=='interior': pass
    # interior
    di=W/2-.12; dt=ws-.02
    body+=[prism([(dash_y+.02,z0+.15),(dash_y-.02,dt-.18),(dash_y-.06,dt-.02),(dash_y+.12,dt+.0),((-.1 if s['kind']=='cabover' else -.09),dt-.03),(-.1,z0+.15)],2*di-.02,'interior',.97,.03,3)]
    sx,sy,sz=seat
    clu=dash_y-.03; body+=[prism([(clu-.02,dt-.2),(clu-.07,dt+.0),(clu-.02,dt+.09),(clu+.2,dt+.06),(clu+.2,dt-.2)],.62,'black',.95,.02,2,x=sx),quad([(sx-.25,clu-.052,dt-.16),(sx+.25,clu-.052,dt-.16),(sx+.25,clu-.062,dt+.045),(sx-.25,clu-.062,dt+.045)],'cluster'),
      box((.0,dash_y-.05,dt-.13),(.34,.05,.22),'black',.02),box((.45,dash_y-.04,dt-.1),(.3,.04,.1),'black',.02)]
    for x in(sx,-sx): 
        zb=sz-.72; body+=[box((x,sy,zb),(.52,.52,.14),'fabric',.05,3),box((x,sy-.3,zb+.42),(.5,.14,.78),'fabric',.06,3,('X',.14)),box((x,sy-.36,zb+.88),(.28,.1,.2),'fabric',.04,3),box((x,sy,(zb+z0)/2),(.35,.35,zb-z0),'black',.02)]
    body.append(tube([(.0+sx*.35,sy+.25,z0+.1),(sx*.35,sy+.3,dt-.35)],.014,'black',8)); body.append(lathe([(0,-.04),(.035,-.02),(.04,.02),(0,.045)],'black',12,'Z',(sx*.35,sy+.3,dt-.32)))
    if L>1.9: body+=[box((0,-L+.4,z0+.75),(2*di,.62,.16),'fabric',.05,3)]
    # volante
    sc=Vector((sx,dash_y-.2,dt-.02)); R=.23; st=[tube([(R*math.cos(a),R*math.sin(a),0) for a in [2*math.pi*i/28 for i in range(28)]],.016,'black',10,closed=True),lathe([(0,-.03),(.07,-.025),(.075,.0),(0,.012)],'black',16,'Z')]
    for a in(-.25,math.pi+.25,-math.pi/2): st.append(tube([(0,0,-.01),(R*math.cos(a),R*math.sin(a),0)],.013,'metal',6))
    steer=join(st,'Steer'); tilt=math.radians(58 if s['kind']=='bonnet' else 48); steer.rotation_euler=(tilt,0,0); steer.location=sc
    body.append(tube([sc+Vector((0,.02,-.03)),(sx,dash_y+.05,dt-.3)],.035,'black',10))
    meta.update(steer_tilt=tilt,eye=[sx,sy+.1,sz+.36],seat=[sx,sy-.05,sz-.62],hip=[sx,sy,sz-.6])
    # limpadores
    wy=.02 if s['kind']=='bonnet' else .05; wp=[]
    for i,x in enumerate((-.75,-.0)):
        a=join([tube([(0,0,0),(.33,-.03,.05)],.011,'black',6),box((.5,-.035,.07),(.62,.02,.03),'black',.006,1)],'Wiper%d'%i); 
        sl_=(s['slope'] if s['kind']=='cabover' else .34)/(H-zw); a.location=(x*.95,wy+.03-(.02),w0-.01); wp.append(a); a.rotation_euler=(math.atan(sl_),0,0)
    # frente
    fr=[]; yF=0
    if s['kind']=='cabover':
        fr+=[prism([(-.62,.38),(.06,.36),(.1,.62),(.04,1.02),(-.62,1.02)],W+.02,'paint' if k!='constelar' else 'black',1,.06,4)]
        gz0,gz1=1.05,1.86
        fr+=[box((0,.015,(gz0+gz1)/2),(1.75,.05,gz1-gz0),'black',.05,3)]
        n={'slats':7,'bar':4,'diag':9,'mesh':5}[s['grille']]
        for i in range(n): z=gz0+.07+(gz1-gz0-.14)*i/(n-1); fr.append(box((0,.045,z),(1.66,.05,.045 if s['grille']!='bar' else .1),'chrome' if s['grille'] in('bar','mesh') else 'metal',.012,1))
        if s['grille']=='diag': fr.append(box((0,.07,(gz0+gz1)/2),(1.9,.03,.05),'chrome',.01,1,('Y',.42)))
        if s['grille']=='mesh': fr.append(lathe([(0,.0),(.13,0),(.14,.03),(.12,.03),(.11,.01),(0,.012)],'chrome',28,'Y',(0,.06,1.62)))
        for sg in(-1,1):
            hx=sg*(W/2-.28); fr+=lampbox((hx,.075,.8),(.42,.08,.2)); fr+=lampbox((sg*(W/2-.62),.085,.53),(.2,.06,.12)); fr.append(box((sg*(W/2-.07),.03,.98),(.1,.1,.07),'blink_l' if sg<0 else 'blink_r',.02))
            for i in range(3): fr.append(box((sg*(W/2-.12),-.35-.0*i,.5+.27*i),(.3,.42,.035),'black',.01,1))
            fr.append(prism([(s['axF']-.78,1.16),(s['axF']-.66,.62),(s['axF']-.6,.62),(s['axF']-.5,1.0),(s['axF']-.25,1.16),(s['axF']+.25,1.16),(s['axF']+.5,1.0),(s['axF']+.6,.6),(-.45,.4),(-.45,1.25),(s['axF']-.78,1.25)],.42,'black',1,.02,2,x=sg*(W/2-.21)))
        zv=w1+.1; fr.append(prism([(-.02-.2,zv),(.2,zv-.16),(.21,zv-.12),(-.2,zv+.05)],W*.9,'black',1,.01,1)) if s['visor'] else None
        nF=0
        if s.get('defl') and H<3.4: fr.append(prism([(-.6,H-.02),(-L+.05,H-.02),(-L+.05,H+.55),(-L+.4,H+.5)],W*.85,'paint',.88,.08,3))
        for i in range(5): fr.append(box((-.8+.4*i,-s['slope']*.75-.02,H-.1),(.12,.08,.045),'marker',.015))
        for sg in(-1,1): fr.append(prism([(-L,1.2),(-L-.5,1.2),(-L-.5,H-.15),(-L,H-.05)],.04,'paint',1,.01,1,x=sg*(W/2-.1)))
        meta['front']=.1; rail0=-.3; meta['cam']=H
    else:
        hd=s['hood']; hw=s['hw']; hz=s['hz']; st_=s['style']; yF=hd
        if st_=='square':
            fr+=[prism([(-.02,1.0),(hd,1.0),(hd,hz-.12),(hd-.05,hz-.06),(-.02,hz)],hw,'paint',.95,.05,4),box((0,hd+.03,(1.0+hz)/2-.05),(hw*.86,.08,hz-1.12),'chrome',.03,3),box((0,hd+.065,(1.0+hz)/2-.05),(hw*.76,.03,hz-1.24),'black',.02,2)]
            for i in range(13): fr.append(box((-.46+.92*i/12,hd+.08,(1+hz)/2-.05),(.02,.03,hz-1.26),'chrome',.004,1))
            fr.append(box((0,hd+.32,.68),(2.45,.12,.42),'chrome',.05,4))
        elif st_=='aero':
            fr+=[prism([(-.02,1.0),(hd-.02,.95),(hd,1.35),(hd-.22,hz-.32),(hd-.8,hz-.1),(-.02,hz)],2.0,'paint',.72,.16,5,front=.86),box((0,hd+.0,1.18),(1.05,.09,.52),'black',.06,3),prism([(hd-.75,.36),(hd+.08,.36),(hd+.14,.7),(hd+.04,.98),(hd-.75,.98)],2.4,'paint',1,.09,4,front=.9)]
            for i in range(6): fr.append(box((0,hd+.045,.98+.08*i),(1.0,.04,.025),'chrome',.006,1))
        else:
            sm=k=='muricoca'
            fr+=[prism([(-.02,1.0),(hd,1.0),(hd+.03,1.35),(hd-.05,hz-.2),(hd-.3,hz-.05),(-.02,hz)],hw,'paint',.8,.17,6,front=.86),box((0,hd+.03,1.27),(hw*.66,.06,.52),'chrome' if not sm else 'paint2',.05,3),box((0,hd+.05,1.27),(hw*.58,.05,.42),'black',.03,2)]
            for i in range(5): fr.append(box((0,hd+.075,1.1+.085*i),(hw*.56,.03,.03),'chrome',.008,1))
            fr.append(box((0,hd+.25,.66),(2.3,.16,.3),'chrome' if not sm else 'paint2',.05,3))
            if sm: fr.append(lathe([(0,0),(.12,0),(.13,.03),(.1,.03),(0,.01)],'chrome',24,'Y',(0,hd+.07,1.5)))
        for sg in(-1,1):
            # para-lama
            ax=s['axF']; o=[]
            pr=[]; n=10
            for i in range(n+1): a=math.pi*(1.02-1.04*i/n); pr.append((ax+.74*math.cos(a),.62+.66*math.sin(a)))
            pr2=[(ax+(.62)*math.cos(math.pi*(1.02-1.04*i/n)),.62+.56*math.sin(math.pi*(1.02-1.04*i/n))) for i in range(n,-1,-1)]
            fr.append(prism(pr+[(ax+.76,.5)]+pr2+[(ax-.76,.5)],.56 if st_!='aero' else .5,'paint',1,.04,3,x=sg*.93,ang=40))
            hx=sg*(.98 if st_!='aero' else .9); 
            if st_=='aero': fr+=lampbox((hx,hd-.06,1.18),(.42,.2,.2)); 
            else: 
                fr+=[lathe([(0,-.16),(.1,-.13),(.135,.0),(.145,.03),(.12,.035)],'chrome',24,'Y',(hx,ax+.86,1.24)),lathe([(.125,.02),(.09,.045),(0,.055)],'head',24,'Y',(hx,ax+.86,1.24)),tube([(sg*hw*.42,ax+.75,1.15),(hx,ax+.76,1.12)],.03,'chrome',8)]
            fr.append(box((sg*1.12,ax+.2,1.32),(.07,.14,.06),'blink_l' if sg<0 else 'blink_r',.02))
            for i in range(2): fr.append(box((sg*(W/2+.0),-.75,.5+.33*i),(.34,.75,.05),'chrome' if chrome else 'black',.01,1))
            fr.append(tube([(sg*(W/2-.02),-1.42,1.5),(sg*(W/2+.05),-1.42,1.52),(sg*(W/2+.05),-1.42,2.3),(sg*(W/2-.06),-1.42,2.32)],.017,'chrome',8))
        if st_!='round':
            for sg in(-1,1): fr.append(cyl((sg*(hw/2+.17 if st_=='square' else 1.12),-.1 if st_=='square' else .2,1.72 if st_=='square' else 1.5),.18 if st_=='square' else .05,.62 if st_=='square' else .2,'chrome','Z',20,bev=.03))
        if s['visor']: fr.append(prism([(-.38,H-.14),(-.0,H-.34),(.01,H-.31),(-.36,H-.08)],W*.88,'chrome' if chrome else 'paint',1,.006,1))
        for i in range(5): fr.append(box((-.7+.35*i,-.5,H+.02),(.1,.08,.06),'marker',.02))
        for x in(-.35,.35): fr.append(lathe([(.02,-.55),(.025,.1),(.09,.25),(.085,.25),(0,.05)],'chrome',14,'Y',(x,-.85,H+.1)))
        if s.get('sleeper'):
            zt=s.get('high',H+.12); a=prism([(-L-s['sleeper'],1.0),(-L+.01,1.0),(-L+.01,H)]+([(-L+.9,H+.02),(-L+.35,zt)] if s.get('high') else [(-L+.01,zt)])+[(-L-s['sleeper'],zt)],W+.12,'paint',.93,.1,4); fr.append(a)
            for sg in(-1,1): fr.append(box((sg*(W/2+.04),-L-.8,2.3),(.05,.5,.34),'glass',.02,3))
        if s.get('stack'):
            for sg in(-1,1): fr+=[cyl((sg*1.12,-L-s.get('sleeper',0)-.14,2.4),.1,2.9,'chrome','Z',22),cyl((sg*1.12,-L-s.get('sleeper',0)-.14,1.6),.14,1.1,'chrome','Z',22,bev=.02)]
            meta['stack']=[1.12,-L-s['sleeper']-.14,3.9]
        L+=s.get('sleeper',0); rail0=hd-.1; meta['front']=hd+.35; meta['cam']=s.get('high',H)
    if 'stack' not in meta:
        if s['kind']=='bonnet' and k!='cascata': fr+=[cyl((1.0,-L-.1,2.15),.07,2.2,'metal','Z',16)]; meta['stack']=[1.0,-L-.1,3.3]
        else: meta['stack']=[-1.05,s['axR'][0]+1.1,.55]; fr.append(cyl((-1.02,s['axR'][0]+1.25,.62),.09,.5,'metal','Y',14))
    fr=[f for f in fr if f]
    # chassi
    ye=s['axR'][-1]-1.0
    for sg in(-1,1): fr.append(prism([(ye,.82),(rail0,.72),(rail0,.98),(ye,1.05)],.09,'black',1,.01,1,x=sg*.42))
    for y in [rail0-.3-i*1.1 for i in range(int((rail0-ye)/1.1))]: fr.append(box((0,y,.88),(.84,.1,.14),'black',.01,1))
    y0,y1=-L-.05 if s['kind']=='bonnet' else -2.15,s['axR'][0]+.75
    y0=min(y0,s['axF']-.8) if s['kind']=='cabover' else -.95 if L<2.2 else -1.3
    for sg in(-1,1):
        ln=max(.5,y0-y1); ln=min(ln,1.6)
        if chrome: fr.append(cyl((sg*.92,y0-ln/2,.72),.31,ln,'chrome','Y',28,bev=.04))
        else: fr.append(box((sg*.92,y0-ln/2,.72),(.56,ln,.56),'metal',.09,4))
        for q in(.2,.8): fr.append(box((sg*.92,y0-ln*q,.72),(.64,.05,.64),'black',.1,3))
        if s.get('defl') and s['pais']=='EU': fr.append(prism([(y0-ln-.1,.32),(s['axF']-.78,.32),(s['axF']-.78,1.05),(y0-ln-.1,1.05)],.05,'paint',1,.015,2,x=sg*1.21))
        # paralama traseiro e lameira
        for ax in s['axR']:
            n=8; a0=[(ax+.64*math.cos(math.pi*(.95-.9*i/n)),.52+.64*math.sin(math.pi*(.95-.9*i/n))) for i in range(n+1)]; a1=[(ax+.6*math.cos(math.pi*(.95-.9*i/n)),.52+.6*math.sin(math.pi*(.95-.9*i/n))) for i in range(n,-1,-1)]; fr.append(prism(a0+a1,.62,'chrome' if chrome else 'black',1,x=sg*.92))
        # lanternas
        fr+=[box((sg*.85,ye-.03,.78),(.5,.06,.16),'black',.02),box((sg*.95,ye-.07,.78),(.2,.03,.11),'tail',.015),box((sg*.75,ye-.07,.78),(.14,.03,.11),'blink_l' if sg<0 else 'blink_r',.015),box((sg*.64,ye-.07,.78),(.06,.03,.11),'reverse',.01)]
    # quinta roda
    fy_=sum(s['axR'])/len(s['axR'])+.12; fr+=[lathe([(0,1.12),(.48,1.12),(.5,1.16),(.12,1.2),(0,1.19)],'metal',28,'Z',(0,fy_,0)),box((0,fy_-.4,1.15),(.24,.5,.05),'black',.01,1),box((0,fy_,1.08),(.9,.5,.08),'black',.01)]
    fr+=[box((0,-L-.25 if s['kind']=='cabover' else -L-.2,1.15),(.8,.3,.5),'metal',.04)]
    for i,x in enumerate((-.15,0,.15)): fr.append(tube([(x,-L-.05,1.7),(x*1.4,(-L+fy_)/2,1.35+.05*i),(x,fy_+.3,1.45)],.016,['rubber','tail','marker'][i] if i==0 else 'rubber',6))
    fr+=[quad([(-.2,meta['front']+.105 if s['kind']=='cabover' and 0 else meta['front']+.045,.44),(-.2+.4,meta['front']+.045,.44),(.2,meta['front']+.045,.57),(-.2,meta['front']+.045,.57)][::-1],'plate',((1,1),(0,1),(0,0),(1,0))) if False else box((0,meta['front']+.02,.5),(.4,.03,.13),'plate',.005,1)]
    # eixos
    for ax in [s['axF']]+s['axR']: fr.append(cyl((0,ax,.52),.07,1.7,'black','X',12)); 
    for ax in s['axR']: fr.append(lathe([(0,-.22),(.2,-.1),(.22,0),(.2,.1),(0,.22)],'black',16,'Y',(0,ax,.52)))
    meta.update(fifth=[0,fy_,1.2],rear=ye,cabL=L,roof=H,headl=[W/2-.28 if s['kind']=='cabover' else .95,meta['front'] if s['kind']=='cabover' else s['axF']+.9,.9 if s['kind']=='cabover' else 1.24])
    for nm,(ex,org) in doors.items(): join(ex,nm,org); meta[nm]=list(org)
    join(body+fr,'Body'); wheel(True,'WheelF',chrome); wheel(False,'WheelR',chrome)
    meta['wipers']=1; export(f'{OUT}/{k}.glb'); json.dump(meta,open(f'{OUT}/{k}.json','w'),ensure_ascii=False)
# ---------------- reboques (origem = pino-rei no plano y=0; piso z=1.25)
TR=dict(bau='Baú',frigo='Frigorífico',graneleiro='Graneleiro',tanque='Tanque',container='Porta-contêiner',cacamba='Caçamba')
def trailer(k):
    reset(); b=[]; Ln=12.6; yf=1.0; yb=yf-Ln; z=1.25; W=2.5; ax=[yb+1.7+1.25*i for i in range(3)][::-1]
    for sg in(-1,1): b.append(prism([(yb+.1,.95),(-2.6,.95),(-1.9,1.1),(yf-.1,1.12),(yf-.1,z-.02),(yb+.1,z-.02)],.12,'black',1,.01,1,x=sg*.5))
    for i in range(10): b.append(box((0,yb+.6+i*1.25,1.13),(2.3,.08,.12),'black',.01,1))
    b.append(cyl((0,0,1.15),.045,.16,'metal'))
    if k in('bau','frigo'):
        b+=[box((0,(yf+yb)/2,z+1.38),(W,Ln,2.7),'paint2',.05,3)]
        for sg in(-1,1):
            for i in range(20 if k=='bau' else 4): b.append(box((sg*(W/2+.008),yb+.35+i*(Ln-.7)/((20 if k=='bau' else 4)-1),z+1.38),(.02,.05,2.5),'metal' if k=='bau' else 'paint2',.004,1))
            b+=[box((sg*W/2,(yf+yb)/2,z+.07),(.05,Ln,.14),'metal',.01,1),box((sg*(W/2+.012),(yf+yb)/2,z+.9),(.008,Ln*.96,.32),'paint',.002,1)]
            b+=[box((sg*.62,yb-.025,z+1.38),(1.18,.04,2.56),'paint2',.02),tube([(sg*.3,yb-.06,z+.15),(sg*.3,yb-.06,z+2.6)],.018,'chrome',8),tube([(sg*.85,yb-.06,z+.15),(sg*.85,yb-.06,z+2.6)],.018,'chrome',8)]
        if k=='frigo': b+=[box((0,yf+.22,z+1.95),(1.9,.45,1.3),'paint2',.08,3),box((0,yf+.45,z+2.0),(1.5,.03,.8),'black',.02)]
    if k=='graneleiro':
        b.append(box((0,(yf+yb)/2,z+.05),(W,Ln,.1),'wood',.01))
        for sg in(-1,1):
            b.append(box((sg*(W/2-.03),(yf+yb)/2,z+.85),(.06,Ln,1.6),'paint',.015)); 
            for i in range(13): b.append(box((sg*(W/2+.02),yb+.2+i*(Ln-.4)/12,z+.85),(.06,.08,1.65),'metal',.01,1))
            b.append(box((sg*(W/2+.0),(yf+yb)/2,z+.55),(.02,Ln*.97,.12),'paint2',.004,1))
        b+=[box((0,yf-.03,z+.95),(W,.06,1.8),'paint',.02),box((0,yb+.03,z+.85),(W,.06,1.6),'paint',.02),prism([(-W/2,z+1.55),(W/2,z+1.55),(W/2-.1,z+1.75),(0,z+2.05),(-W/2+.1,z+1.75)],Ln-.1,'tarp',1,.04,2)]
        o=b[-1]; o.data.transform(Matrix.Translation((0,(yf+yb)/2,0))@Matrix.Rotation(math.pi/2,4,'Z'))
        for i in range(9): b.append(tube([(-W/2+.02,yb+.5+i*1.45,z+1.58),(-W/2+.12,yb+.5+i*1.45,z+1.77),(0,yb+.5+i*1.45,z+2.07),(W/2-.12,yb+.5+i*1.45,z+1.77),(W/2-.02,yb+.5+i*1.45,z+1.58)],.022,'black',6))
    if k=='tanque':
        c=z+1.12; b.append(lathe([(0,yb),(.7,yb+.08),(1.05,yb+.3),(1.12,yb+.6),(1.12,yf-.6),(1.05,yf-.3),(.7,yf-.08),(0,yf)],'chrome',44,'Y',(0,0,c)))
        for i in range(7): b.append(lathe([(1.12,-.03),(1.15,-.02),(1.15,.02),(1.12,.03)],'metal',44,'Y',(0,yb+.9+i*(Ln-1.8)/6,c)))
        b.append(box((0,(yf+yb)/2,c+1.15),(.6,Ln*.8,.04),'metal',.01))
        for i in range(4): b.append(lathe([(.25,0),(.27,.14),(.2,.18),(0,.19)],'metal',20,'Z',(0,yb+2+i*2.7,c+1.12)))
        for sg in(-1,1): b+=[box((sg*.8,yb+2.95,z+.12),(.5,4.2,.05),'black',.02),box((sg*1.02,(yf+yb)/2,c),(.3,Ln*.7,.1),'paint',.03)]
        for i in range(8): b.append(tube([(-.22,yb-.05,z+.1+i*.28),(.22,yb-.05,z+.1+i*.28)],.014,'chrome',6))
    if k=='container':
        b.append(box((0,(yf+yb)/2,z+.0),(W,Ln,.08),'black',.01)); zc=z+.06+1.3; bm=bmesh.new(); 
        b.append(box((0,(yf+yb)/2,zc),(2.38,12.1,2.55),'paint',.01,1))
        for sg in(-1,1):
            for i in range(44): b.append(box((sg*1.2,yb+.45+i*(11.75/43),zc),(.05,.13,2.3),'paint',.015,1))
            for y in(yf-.28,yb+.28): b.append(box((sg*1.17,y,zc),(.12,.12,2.62),'paint',.01,1))
            for x in(.3,.85): b.append(tube([(sg*x,yb+.2,zc-1.2),(sg*x,yb+.2,zc+1.2)],.02,'metal',6))
    if k=='cacamba':
        b.append(prism([(yb,z+.35),(yb+.3,z),(yf-.6,z),(yf,z+.6),(yf,z+1.75),(yb,z+1.75)],W,'paint',1,.04,2)); inn=prism([(yb+.1,z+.4),(yb+.35,z+.1),(yf-.65,z+.1),(yf-.1,z+.62),(yf-.1,z+2),(yb+.1,z+2)],W-.16,'metal',1); boolean(b[-1],inn)
        for sg in(-1,1):
            for i in range(12): b.append(box((sg*(W/2+.03),yb+.4+i*1.05,z+.9),(.07,.09,1.6),'paint',.015,1))
        h=prism([(yb+.3,z+1.2),(yf-.3,z+1.2),(yf-1.5,z+1.65),((yf+yb)/2,z+1.9),(yb+1.5,z+1.65)],W-.2,'wood',.5,.1,3); b.append(h)
    for sg in(-1,1):
        n=8
        for a in ax: b.append(prism([(a+.62*math.cos(math.pi*i/n),.52+.62*math.sin(math.pi*i/n)) for i in range(n+1)]+[(a+.58*math.cos(math.pi*i/n),.52+.58*math.sin(math.pi*i/n)) for i in range(n,-1,-1)],.6,'black',1,x=sg*.93))
        b+=[box((sg*.9,yb-.05,.98),(.55,.07,.2),'black',.02),box((sg*1.0,yb-.09,.98),(.22,.03,.14),'tail',.015),box((sg*.78,yb-.09,.98),(.14,.03,.14),'blink_l' if sg<0 else 'blink_r',.015),box((sg*.92,ax[-1]-.72,.42),(.6,.03,.5),'rubber',.005,1)]
        for i in range(6): b.append(box((sg*1.245,yb+1+i*2.1,1.14),(.03,.1,.05),'marker',.008,1))
        b.append(box((sg*1.18,(-3+ax[0])/2,.72),(.04,ax[0]*-1-4.0,.5),'black',.01,1))
    b+=[box((0,yb-.02,.55),(2.3,.1,.12),'black',.02),box((0,yb-.08,.72),(.4,.02,.13),'plate',.004,1)]
    for a in ax: b.append(cyl((0,a,.52),.07,1.7,'black','X',12))
    join(b,'Body'); lg=[]
    for sg in(-1,1): lg+=[box((sg*.75,-2.2,.62),(.1,.1,1.0),'metal',.01),box((sg*.75,-2.2,.1),(.26,.26,.04),'metal',.01)]
    join(lg,'Legs'); wheel(False,'WheelR',False)
    export(f'{OUT}/t_{k}.glb'); json.dump(dict(name=TR[k],ax=ax,rear=yb,front=yf,trackR=1.06,r=WR),open(f'{OUT}/t_{k}.json','w'),ensure_ascii=False)
if WHICH in SP: build(WHICH,SP[WHICH])
else: trailer(WHICH)

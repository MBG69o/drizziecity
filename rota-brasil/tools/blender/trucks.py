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
    # ---------------- interior detalhado (no proprio "Cab", some a distancia)
    di=W/2-.12; dt=ws-.02; sx,sy,sz=seat; bon=s['kind']=='bonnet'; US=s['pais']=='US'; old=k in('jacare','muricoca'); cab=[]; trim='trim' if US or old else 'metal'; bz='chrome' if US or old else 'metal'
    def xf(o,M): 
        for q in(o if isinstance(o,list) else [o]): q.data.transform(M)
        return o
    TR_=lambda x,y,z:Matrix.Translation((x,y,z)); RX=lambda a:Matrix.Rotation(a,4,'X'); RZ=lambda a:Matrix.Rotation(a,4,'Z')
    cab+=[prism([(dash_y+.02,z0+.15),(dash_y-.02,dt-.2),(dash_y-.075,dt-.03),(dash_y-.05,dt+.0),(dash_y+.12,dt+.004),((-.1 if not bon else -.09),dt-.03),(-.1,z0+.15)],2*di-.02,'dash',.97,.018,4)]
    # moldura do quadro de instrumentos, inclinada para o motorista
    c=dash_y-.07; yb,zb,yt,zt=c-.03,dt-.085,c+.06,dt+.115; hw_=.265
    cab.append(prism([(yb-.03,zb-.035),(yb+.004,zb-.006),(yt+.004,zt+.004),(yt-.07,zt+.047),(yt-.06,zt+.06),(yt+.03,zt+.045),(yt+.17,dt-.01),(yt+.17,dt-.2),(yb+.02,dt-.2)],.6,'dash',1,.007,3,x=sx,ang=20))
    for sg in(-1,1): cab.append(prism([(yb-.035,zb-.035),(yt-.072,zt+.047),(yt-.06,zt+.06),(yt+.03,zt+.045),(yb+.05,zb-.035)],.03,'dash',1,.008,3,x=sx+sg*.292))
    cab.append(quad([(sx-hw_,yb,zb),(sx+hw_,yb,zb),(sx+hw_,yt,zt),(sx-hw_,yt,zt)],'cluster')); up=Vector((0,yt-yb,zt-zb)); hu=up.length; up/=hu; nn=Vector((0,-up.z,up.y))
    for u in(.21,.79):
        o=Vector((sx-hw_+2*hw_*u,yb,zb))+up*hu*.5+nn*.003; cab.append(tube([o+Vector((1,0,0))*math.cos(a)*hu*.475+up*math.sin(a)*hu*.475 for a in [2*math.pi*i/48 for i in range(48)]],.0042,bz,8,closed=True))
    meta['clu']=[sx,yb,zb,yt,zt]
    # console central voltado ao motorista
    kx=sx+.53; pan=[]; ph=.33; pan+=[box((0,.03,-ph/2),(.36,.1,ph),'dash',.02,3),box((0,-.022,-ph/2),(.335,.012,ph-.03),trim,.008,2)]
    pan+=[box((0,-.03,-.075),(.27,.02,.075),'black',.006,2),quad([(-.085,-.0412,-.1),(.085,-.0412,-.1),(.085,-.0412,-.052),(-.085,-.0412,-.052)],'lcd')]
    for x in(-.113,.113): pan+=[cyl((x,-.05,-.075),.017,.03,'black','Y',20,bev=.003),cyl((x,-.0665,-.075),.0125,.003,bz,'Y',20)]
    for i in range(6): pan.append(box((-.0625+.025*i,-.043,-.1065),(.02,.008,.008),'sw',.002,1))
    for i in range(6): x=-.125+.05*i; pan+=[box((x,-.031,-.155),(.041,.012,.05),'black',.004,2),box((x,-.039,-.155),(.031,.012,.04),'dash',.004,2,('X',.16*(-1)**i)),box((x,-.0455,-.143),(.012,.004,.004),'swl' if i%3 else 'swr',.001,1)]
    for i in range(3): x=-.1+.1*i; pan+=[lathe([(0,-.034),(.036,-.034),(.036,-.03),(0,-.026)],'black',26,'Y',(x,0,-.235)),lathe([(0,-.064),(.021,-.062),(.0235,-.034),(0,-.034)],'black',22,'Y',(x,0,-.235)),box((x,-.0645,-.223),(.004,.004,.018),'swl',.001,1),tube([(x+.0375*math.cos(a),-.0325,-.235+.0375*math.sin(a)) for a in [2*math.pi*j/26 for j in range(26)]],.0022,bz,6,closed=True)]
    pan+=[box((0,-.036,-.29),(.25,.03,.012),'black',.003,1),box((-.06,-.034,-.29),(.022,.05,.02),'black',.004,1)]
    MP=TR_(kx,dash_y-.075,dt-.02)@RZ(-.30)@RX(-.16); cab+=xf(pan,MP); r_=MP@Vector((0,-.0425,-.076)); meta['radio']=list(r_); meta['radio_r']=[-.16,-.30]
    # valvulas de ar (amarela e vermelha)
    for i,m_ in enumerate(('valvy','valvr')): cab+=xf([cyl((0,-.02,0),.008,.05,'metal','Y',12),lathe([(0,-.062),(.02,-.06),(.024,-.05),(.02,-.04),(0,-.038)],m_,8 if i else 4,'Y')],TR_(sx+.325,dash_y-.062,dt-.07-.075*i))
    # difusores de ar
    def vent(x,y,z,w,h): 
        o=[box((x,y,z),(w,.03,h),'black',.008,2),tube([(x+w/2*a,y-.016,z+h/2*b) for a,b in((-1,-1),(1,-1),(1,1),(-1,1))],.0035,bz,6,closed=True)]; return o+[box((x,y-.014,z-h/2+h*(i+.5)/5),(w-.014,.022,.003),'metal',.001,1,('X',.5)) for i in range(5)]+[box((x,y-.024,z),(.01,.012,.016),'black',.002,1)]
    for x in(sx-.36 if sx-.36>-di+.07 else -di+.08,di-.13,di-.36): cab+=vent(x,dash_y-.066,dt-.075,.13,.07)
    # lado do passageiro: friso, porta-luvas, alca
    gx=(kx+.2+di)/2; gw=di-kx-.24; cab+=[box((gx,dash_y-.052,dt-.145),(gw,.02,.03),trim,.006,2),box((gx,dash_y-.036,dt-.25),(gw,.03,.15),'dash',.012,3),box((gx,dash_y-.056,dt-.2),(.09,.014,.018),bz,.005,2)]
    # GPS no suporte
    gp=[box((0,.008,0),(.2,.014,.125),'black',.006,3),quad([(-.092,-.0002,-.054),(.092,-.0002,-.054),(.092,-.0002,.054),(-.092,-.0002,.054)],'gps')]; MG=TR_(sx+.415,dash_y-.02,dt+.105)@RZ(-.42)@RX(-.28); cab+=xf(gp,MG); cab+=[tube([(sx+.415,dash_y-.0,dt+.09),(sx+.42,dash_y+.045,dt+.03),(sx+.42,dash_y+.05,dt-.01)],.008,'black',8),lathe([(0,.0),(.035,0),(.03,.012),(0,.014)],'black',18,'Z',(sx+.42,dash_y+.05,dt+.0))]
    # copo, prancheta e bone sobre o painel
    cx_=di-.2; cab+=[lathe([(0,0),(.028,0),(.038,.1),(.04,.103),(.036,.106),(.034,.1),(0,.098)],'paint2',20,'Z',(kx+.24,dash_y+.05,dt)),lathe([(.0315,.03),(.0365,.03),(.039,.07),(.034,.07)],'trim',20,'Z',(kx+.24,dash_y+.05,dt))]; cab+=xf([box((0,0,.006),(.22,.31,.006),'trim',.003,1),box((0,-.005,.0105),(.2,.28,.003),'paint2',.001,1),box((0,.14,.016),(.09,.03,.012),'chrome',.004,1)],TR_(cx_-.02,dash_y+.12 if not bon else dash_y+.08,dt+.004)@RZ(.35)@Matrix.Scale(.72,4))
    # coluna, chaves de seta e volante
    WY,WZ=dash_y-.2,dt-.09; sc=Vector((sx,WY,WZ)); tilt=math.radians(58 if bon else 50); CM=TR_(sx,WY,WZ)@RX(tilt); cab+=xf([cyl((0,0,-.15),.036,.24,'black','Z',18),box((0,0,-.085),(.13,.12,.075),'dash',.022,4),tube([(-.05,.0,-.075),(-.12,.01,-.07),(-.185,.012,-.062)],[.008,.0065,.009],'black',10),tube([(.05,.0,-.075),(.12,.01,-.07),(.185,.012,-.062)],[.008,.0065,.009],'black',10),cyl((-.19,.012,-.061),.0105,.022,'swg','X',12)],CM)
    R=.23; st=[tube([(R*math.cos(a),R*math.sin(a),0) for a in [2*math.pi*i/48 for i in range(48)]],.0165,'trim' if US else 'rimm',12,closed=True)]
    def spoke(a,m_,w0=.034,w1=.024): return xf(prism([(.03,-.026),(.03,-.012),(.16,-.004),(R-.006,.004),(R-.006,-.008),(.15,-.018)],w0,m_,1,.004,2),Matrix.Rotation(a-math.pi/2,4,'Z'))
    for a in((-.22,math.pi+.22,-math.pi/2) if bon else (-.1,math.pi+.1,-math.pi/2+.42,-math.pi/2-.42)): st.append(spoke(a,'metal' if bon else 'rimm'))
    st+=[lathe([(0,-.034),(.07,-.032),(.078,-.012),(.07,.006),(.045,.014),(0,.016)],'rimm',30,'Z'),tube([(.069*math.cos(a),.069*math.sin(a),.0065) for a in [2*math.pi*i/36 for i in range(36)]],.0024,'chrome',6,closed=True)]
    st+=[lathe([(0,.015),(.021,.016),(.023,.019),(.019,.021),(0,.02)],'chrome',24,'Z')]
    if not bon:
        for sg in(-1,1): st+=[box((sg*.108,.004+.016*j,.0035),(.024,.012,.008),'sw',.003,1) for j in(-1,0,1)]
    for a in(math.pi/2,): st.append(tube([(R*math.cos(a+b),R*math.sin(a+b),0) for b in(-.05,0,.05)],.0172,'valvr',12))
    steer=join(st,'Steer'); steer.rotation_euler=(tilt,0,0); steer.location=sc
    # pedais (nos proprios, giram pela dobradica) e alavanca
    for nm,x,w_,h_ in(('PedG',.17,.07,.2),('PedB',.02,.09,.075),('PedC',-.15,.085,.075)): join([tube([(0,.03,.3),(0,.02,.12),(0,-.02,.03)],.009,'metal',8),box((0,-.03,.0),(w_,.016,h_),'rubber',.006,2,('X',-.5))]+[box((0,-.04+.005*j,-h_*.35+h_*.7*j/3+.0),(w_*.85,.006,.006),'metal',.001,1,('X',-.5)) for j in range(4)],nm).location=(sx+x,dash_y-.02,z0+.16)
    lx=sx+.40 if bon else sx+.38; ly=sy+.27; lz=z0+.1; kn=Vector((lx,WY+.0,WZ-.10)) if bon else Vector((lx,ly+.05,sz-.42)); L_=kn-Vector((lx,ly,lz)); sh=[tube([(0,0,0),L_*.5+Vector((0,.015,0)),L_*.93],[.011,.0095,.008],'chrome' if bon else 'black',10),lathe([(0,-.036),(.013,-.034),(.024,-.008),(.0245,.008),(.015,.024),(0,.027)],'rimm' if not US else 'trim',18,'Z',L_),lathe([(0,.0262),(.011,.0255),(0,.028)],'chrome',14,'Z',L_)]; join(sh,'Shift').location=(lx,ly,lz); meta['shift']=[lx,ly,lz]; meta['knob']=list(kn)
    cab.append(lathe([(.085,-.04),(.07,.0),(.05,.03),(.055,.04),(.032,.06),(.036,.07),(.014,.1),(0,.1)],'rubber',18,'Z',(lx,ly,lz)))
    # bancos com abas, gomos e cinto
    for x in(sx,-sx):
        zb_=sz-.72; q=[box((x,sy,zb_),(.44,.52,.13),'seat',.045,4)]+[box((x+sg*.235,sy+.01,zb_+.025),(.09,.5,.15),'seat2',.04,4) for sg in(-1,1)]+[box((x,sy-.16+.115*i,zb_+.062),(.4,.105,.03),'seat',.014,3) for i in range(4)]
        bk=[box((0,0,.4),(.4,.13,.74),'seat',.05,4)]+[box((sg*.215,.045,.36),(.085,.16,.62),'seat2',.038,4) for sg in(-1,1)]+[box((0,.066,.13+.125*i),(.34,.03,.112),'seat',.014,3) for i in range(5)]+[box((0,.0,.9),(.3,.1,.2),'seat',.042,4)]+[cyl((sg*.07,0,.79),.008,.08,'chrome','Z',8) for sg in(-1,1)]
        q+=xf(bk,TR_(x,sy-.29,zb_+.02)@RX(.14)); q+=[box((x,sy,(zb_+z0)/2),(.34,.34,zb_-z0),'black',.02),box((x+sg_*.27 if (sg_:=1 if x<0 else -1) else x,sy-.12,zb_+.16),(.055,.3,.05),'seat',.02,3)]
        so=-1 if x<0 else 1; q+=[tube([(so*(di-.03),sy-.36,sz+.42),(so*(di-.05),sy-.36,zb_-.1)],.012,'black',6),box((so*(di-.03),sy-.36,sz+.44),(.03,.05,.08),'black',.008,2)]; cab+=q
    if L>1.9: cab+=[box((0,-L+.4,z0+.75),(2*di,.62,.16),'seat',.05,3),box((0,-L+.38,z0+.85),(2*di-.2,.5,.05),'seat2',.022,2)]
    # cortina ondulada nas laterais traseiras
    for sg in(-1,1): cab.append(tube([(sg*(di-.05),yB-.03,w1+.06),(sg*(di-.05),-L+.12,w1+.06)],.008,'chrome',6)) if L>1.5 else None
    for sg in(-1,1):
        y0c=yB-.05; n=22; a_=[(sg*(di-.055)+.018*math.sin(i*1.35),y0c-.2*i/n) for i in range(n+1)]; me=bpy.data.meshes.new('cort'); me.from_pydata([(x,y,z) for z in(w0-.25,w1+.05) for x,y in a_],[],[(i,i+1,n+2+i,n+1+i) for i in range(n)]+[(n+1+i,n+2+i,i+1,i) for i in range(n)]); me.materials.append(mat('seat2')); o=bpy.data.objects.new('cort',me); bpy.context.scene.collection.objects.link(o); cab.append(o)
    # teto: luz de cortesia, quebra-sois, console, alcas e radio PX
    zr=H-.085; yr=-1.0; cab+=[box((0,yr,zr-.012),(.3,.13,.035),'dash',.012,3),box((0,yr,zr-.032),(.2,.08,.018),'dome',.008,3)]+[box((x,yr,zr-.032),(.022,.03,.014),'black',.003,1) for x in(-.123,.123)]
    yv=(-.46 if bon else -.02-s['slope']*(w1-zw)/(H-zw)-.13)
    for x in(sx,-sx): cab.append(box((x,yv-.02,w1+.035),(.5,.018,.15),'seat2' if old else 'dash',.008,2,('X',-.35)))
    px=[box((0,0,0),(.2,.15,.055),'black',.006,2),quad([(-.03,-.0756,-.012),(.045,-.0756,-.012),(.045,-.0756,.014),(-.03,-.0756,.014)],'lcd')]+[cyl((x,-.082,-.002),.012,.018,'metal','Y',16) for x in(-.07,.075)]; cab+=xf(px,TR_(.0,yv-.02,w1+.05)@RX(.12))
    hel=[(.115+.008*math.cos(i*.9),yv-.075+.008*math.sin(i*.9),w1+.03-.0021*i*(1-i/170)) for i in range(86)]; cab+=[tube(hel,.0022,'black',5),box((.115,yv-.075,w1-.09),(.05,.028,.07),'black',.01,3)]
    for sg in(-1,1): cab.append(tube([(sg*(di-.02),-.40 if bon else -.36,w0+.1),(sg*(di-.075),-.42 if bon else -.38,w0+.14),(sg*(di-.09),-.46 if bon else -.42,w0+.32),(sg*(di-.045),-.48 if bon else -.44,w0+.37)],.011,'dash',8))
    cab.append(box((0,(dash_y-.05-L)/2,z0+.09),(2*di,L+dash_y,.02),'rubber',.004,1))
    # pingente do para-brisa: terco nos brasileiros, dados nos americanos, arvorezinha nos europeus
    if US: sw=[tube([(0,0,0),(.0,0,-.1)],.0016,'paint2',5),tube([(0,0,0),(.03,.01,-.13)],.0016,'paint2',5)]+[box((x,y,z),(.045,.045,.045),'valvr',.007,3,('Z',r_)) for x,y,z,r_ in((0,0,-.12,.4),(.032,.012,-.152,1.0))]+[box((x,y-.0235,z),(.008,.002,.008),'paint2',.001,1,('Z',0)) for x,y,z in((0,-.004,-.12),(.032,.008,-.152))]
    elif s['pais']=='BR': pt=[(.026*math.sin(2*math.pi*i/26),0,-.075+.075*math.cos(2*math.pi*i/26)*(1 if i else 1)) for i in range(26)]; sw=[tube(pt,.0012,'metal',4,closed=True)]+[lathe([(0,-.0045),(.0045,0),(0,.0045)],'trim',8,'Z',p) for p in pt]+[tube([(0,0,-.15),(0,0,-.172)],.0012,'metal',4),box((0,0,-.195),(.007,.006,.05),'trim',.002,1),box((0,0,-.187),(.03,.006,.007),'trim',.002,1)]
    else: sw=[tube([(0,0,0),(0,0,-.09)],.0013,'paint2',5),xf(prism([(0,-.09),(.024,-.125),(.012,-.125),(.032,-.16),(.007,-.16),(.007,-.178),(-.007,-.178),(-.007,-.16),(-.032,-.16),(-.012,-.125),(-.024,-.125)],.004,'tree',1),RZ(math.pi/2))]
    join(sw,'Swing').location=(sx+.40,yv+.02,w1-.03); meta['swing']=1; meta['dome']=[0,yr,zr-.06]
    for nm in doors:
        ex,o_=doors[nm]; sg=-1 if nm=='DoorL' else 1; X=sg*(W/2*.985-.142); ym=(dA+dB)/2; ex+=[lathe([(0,-sg*.004),(.07,-sg*.004),(.078,0),(.078,sg*.02)] if sg<0 else [(.078,.02),(.078,0),(.07,-.004),(0,-.004)],'black',24,'X',(X,ym+.2,ws-.42))]+[box((X-sg*.004,ym+.2,ws-.42+.018*i),(.004,.12*math.cos(i*.32),.004),'metal',.001,1) for i in range(-3,4)]
        ex+=[box((X-sg*.012,ym-.04,ws-.115),(.03,.72,.03),trim,.008,2),box((X-sg*.02,ym+.24,ws-.2),(.02,.11,.028),'chrome',.008,3)]+([cyl((X-sg*.016,ym-.22,ws-.29),.02,.02,'chrome','X',14),tube([(X-sg*.024,ym-.22,ws-.29),(X-sg*.03,ym-.13,ws-.27)],.006,'chrome',8),cyl((X-sg*.05,ym-.13,ws-.27),.011,.036,'black','X',12)] if bon else [box((X-sg*.05,ym+.02,ws-.128),(.05,.13,.012),'black',.004,1)]+[box((X-sg*.05,ym-.02+.035*i,ws-.12),(.026,.024,.01),'sw',.003,1) for i in range(3)])
    meta.update(steer_tilt=tilt,eye=[sx,sy+.1,dt+.41],seat=[sx,sy-.05,sz-.62],hip=[sx,sy,sz-.6])
    join([o for o in cab if o],'Cab')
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

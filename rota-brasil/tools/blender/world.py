import sys,os; sys.path.insert(0,os.path.dirname(__file__)); from lib import *
import random
OUT=sys.argv[1]; WHICH=sys.argv[2]; reset()
COL.update(plaster=(.85,.83,.78,1),brick=(.6,.3,.2,1),roof=(.65,.3,.18,1),cmetal=(.7,.72,.74,1),concrete=(.6,.6,.58,1),window=(.1,.14,.18,1),dark=(.05,.05,.05,1),blue=(.05,.25,.6,1),yellow=(.95,.7,.05,1),white=(.9,.9,.88,1),red=(.75,.05,.04,1),green=(.05,.4,.15,1),lampglow=(1,.85,.6,1),stone=(.7,.68,.62,1),skin=(.55,.36,.25,1),shirt=(.7,.7,.7,1),jeans=(.12,.16,.28,1),hair=(.05,.035,.03,1),shoe=(.05,.04,.04,1),fur=(.75,.7,.62,1),fur2=(.35,.22,.12,1),earth=(.5,.26,.15,1),screen=(.1,.3,.4,1),bark=(.3,.22,.16,1),leaf=(1,1,1,1),cactus=(.22,.38,.2,1),flower=(1,.75,.05,1))
def wx(*a,**k): return box(*a,**k)
def win(c,s,ax='Y'): # janela com moldura
    x,y,z=c; w,h=s
    if ax=='Y': return [box(c,(w+.14,.1,h+.14),'white',.01,1),box((x,y+.0,z),(w,.13,h),'window',.005,1),box((x,y,z),(.05,.15,h),'white',.004,1)]
    return [box(c,(.1,w+.14,h+.14),'white',.01,1),box(c,(.13,w,h),'window',.005,1),box(c,(.15,.05,h),'white',.004,1)]
def door(c,s,m='wood'): return [box(c,(s[0]+.14,.1,s[1]+.07),'white',.01,1),box(c,(s[0],.14,s[1]),m,.01,1)]
def gable(w,d,z,h,ov=.5,m='roof',t=.12):
    return prism([(-w/2-ov,z-ov*h/(w/2)),(0,z+h),(w/2+ov,z-ov*h/(w/2)),(w/2+ov,z-ov*h/(w/2)+t),(0,z+h+t),(-w/2-ov,z-ov*h/(w/2)+t)],d+2*ov,m,1)
def rotz(o,a,c=(0,0,0)): o.data.transform(Matrix.Translation(Vector(c))@Matrix.Rotation(a,4,'Z')); return o
def tankbox(x,y,z): return [lathe([(0,0),(.62,0),(.75,.85),(.8,.87),(.78,.95),(0,1.1)],'blue',20,'Z',(x,y,z))]
def buildings():
    # casa terrea (frente +Y)
    b=[box((0,0,1.5),(9,7,3),'plaster',.02,1),rotz(gable(7,9,3,1.7),math.pi/2)]; tri=prism([(-3.5,3),(3.5,3),(0,4.7)],8.9,'plaster'); b.append(rotz(tri,math.pi/2) if False else tri)
    bpy.data.objects.remove(b[1]); b[1]=gable(7,9,3,1.7)
    b+=door((-.5,3.5,1.05),(.95,2.1))+win((2.3,3.5,1.6),(1.6,1.2))+win((-3,3.5,1.6),(1.4,1.2))+win((4.5,0,1.6),(1.4,1.2),'X')+win((-4.5,0,1.6),(1.4,1.2),'X')
    b+=[box((0,6.9,.9),(9.6,.18,1.8),'plaster',.01,1),box((-1.2,6.92,.95),(3,.12,1.9),'cmetal',.01,1),box((-4.75,3.4,.9),(.18,7,1.8),'plaster',.01,1),box((4.75,3.4,.9),(.18,7,1.8),'plaster',.01,1)]; join(b,'house1')
    b=[box((0,0,3.05),(8,8,6.1),'plaster',.02,1),box((0,0,6.25),(8.5,8.5,.3),'concrete',.02,1),box((0,4.6,3.05),(5,1.3,.15),'concrete',.01,1)]+tankbox(2,-2,6.4)
    for i in range(11): b.append(cyl((-2.4+i*.48,5.2,3.6),.02,1,'metal','Z',6))
    b+=[box((0,5.2,4.1),(5,.06,.06),'metal',.01,1)]+door((0,4,1.1),(1.1,2.2))+door((0,4,4.2),(1.8,2.2),'window')+win((-2.8,4,1.6),(1.4,1.2))+win((2.8,4,1.6),(1.4,1.2))+win((-3,4,4.6),(1.3,1.2))+win((3,4,4.6),(1.3,1.2))+win((4,0,1.6),(1.6,1.2),'X')+win((4,0,4.6),(1.6,1.2),'X')+win((-4,0,4.6),(1.6,1.2),'X'); join(b,'house2')
    b=[box((0,0,1.45),(7,8,2.9),'brick',.01,1),box((0,0,2.98),(7.4,8.4,.18),'concrete',.01,1),box((-.7,-1,4.4),(5.6,6,2.7),'brick',.01,1),box((-.7,-1,5.82),(6,6.4,.16),'concrete',.01,1)]+tankbox(-1.5,-2,5.9)
    for x in(-3.3,3.3): b.append(box((x,3.8,1.5),(.25,.25,3),'concrete',.01,1)); b+=[cyl((x,3.6,3.5),.012,.9,'metal','Z',5) for _ in(0,)]
    b+=door((.6,4,1.05),(.95,2.1),'cmetal')+win((-1.8,4,1.6),(1.5,1.1))+win((-1.5,2,4.5),(1.3,1.1))+win((3.5,0,1.6),(1.2,1),'X')+[prism([(2,3),(2.4,3),(5.6,.1),(5.2,0)],1,'concrete',1,x=3.0) if 0 else box((1.8,2.6,3.5),(.08,2.2,.9),'cmetal',.01,1)]; join(b,'house3')
    b=[box((0,0,2.1),(6,10,4.2),'plaster',.01,1),box((0,4.95,4.6),(6.1,.3,1),'plaster',.03,2),box((0,5.05,4.15),(6.3,.35,.16),'white',.02,1),box((0,5.05,5.15),(6.3,.4,.14),'white',.02,1),prism([(-5,4.2),(4.8,4.2),(4.8,4.5),(-5,4.9)],5.8,'roof')]
    for x,d in((-1.9,1),(0,0),(1.9,0)): b+=(door((x,5,1.25),(.95,2.5),'blue') if d else door((x,5,1.6),(.95,1.8),'blue'))+[box((x,5.05,2.75 if not d else 2.75),(1.3,.16,.14),'white',.02,1)]
    join(b,'house4')
    b=[box((0,0,2.1),(9,9,4.2),'plaster',.01,1),box((0,4.55,3.5),(8.6,.15,.95),'red',.02,1),prism([(4.5,2.95),(6.1,2.55),(6.1,2.6),(4.5,3.02)],8.8,'green',1),box((-2,4.52,1.35),(3.6,.12,2.6),'cmetal',.01,1),box((2.2,4.52,1.4),(3.4,.12,2.3),'window',.01,1),box((0,0,4.3),(9.3,9.3,.2),'concrete',.01,1)]
    for x in(-2.6,.9,2.9): b+=[lathe([(0,.72),(.42,.72),(.42,.76),(0,.76)],'yellow',18,'Z',(x,6.6,0)),cyl((x,6.6,.36),.03,.72,'metal','Z',8)]+[box((x+.65*math.cos(a),6.6+.65*math.sin(a),.44),(.36,.36,.05),'yellow',.01,1) for a in(0,2.1,4.2)]
    join(b,'shop1')
    b=[box((0,-6,3.5),(9,18,7),'plaster',.02,1),gable(9,18,7,3.2) ,prism([(-4.5,7),(4.5,7),(0,10.2)],.1,'plaster')]; bpy.data.objects.remove(b.pop()); b[1].data.transform(Matrix.Translation((0,0,0)))
    bpy.data.objects.remove(b[1]); g=gable(9,18,7,3.2,.4); rotz(g,math.pi/2,(0,-6,0)); b[1]=g; t=prism([(-4.5,7),(4.5,7),(0,10.2)],17.9,'plaster'); rotz(t,math.pi/2,(0,-6,0)); b.append(t)
    b+=[box((0,4,6.5),(3.6,3.6,13),'plaster',.03,1),lathe([(2.7,13),(0,18)],'roof',4,'Z',(0,4,0)),box((0,4,18.7),(.12,.12,1.7),'white',.01,1),box((0,4,18.9),(.9,.12,.12),'white',.01,1),box((0,5.85,1.6),(1.7,.2,3.2),'wood',.03,1),lathe([(0,0),(.8,0),(.8,.1),(0,.1)],'window',24,'Y',(0,5.78,7.5))]+[box((0,5.82,10.8),(1.1,.1,1.9),'dark',.04,1)]
    for y in(-1,-5,-9,-13): b+=win((4.5,y,3.6),(.9,2.4),'X')+win((-4.5,y,3.6),(.9,2.4),'X')
    join(b,'church')
    n=14; arc=[(-13+26*i/n,7+2.6*math.sin(math.pi*i/n)) for i in range(n+1)]
    b=[box((0,0,3.5),(40,26,7),'cmetal',.02,1),prism(arc+[(13.4,6.9),(-13.4,6.9)],40.6,'cmetal'),box((0,0,.6),(40.3,26.3,1.2),'concrete',.02,1),box((0,13.1,6.1),(40.2,.2,.9),'green',.02,1),box((-14,13.3,7.6),(9,.25,1.8),'white',.03,1)]
    for i in range(5): x=-14+i*7; b+=[box((x,13.08,2.7),(3.6,.16,3.4),'white',.02,1),box((x,13.5,1.),(3.9,.9,.3),'dark',.04,1),prism([(13,5.05),(15.6,4.6),(15.6,4.7),(13,5.2)],4.6,'green',1,x=x),box((x-2.1,13.3,.9),(.2,.5,1.8),'yellow',.03,1),box((x+2.1,13.3,.9),(.2,.5,1.8),'yellow',.03,1)]
    join(b,'warehouse')
    b=[]
    for i in range(3):
        for j in range(2): b+=[lathe([(3.4,0),(3.4,11),(3.5,11),(.5,13.4),(.5,14),(0,14.1)],'cmetal',28,'Z',(i*7.4-7.4,j*7.4-3.7,0))]+[lathe([(3.4,z),(3.46,z+.05),(3.4,z+.1)],'metal',28,'Z',(i*7.4-7.4,j*7.4-3.7,0)) for z in range(1,11,2)]
    b+=[box((0,0,14.6),(16,1,.7),'metal',.02,1),box((9.8,0,9),(2,2,18),'cmetal',.02,1)]; join(b,'silo')
    b=[box((0,0,6.1),(26,14,1),'white',.06,2),box((0,0,6.1),(26.1,14.1,.42),'green',.02,1),box((0,0,6.1),(26.15,14.15,.12),'yellow',.01,1)]+[box((x,y,2.8),(.5,.5,5.6),'white',.04,1) for x in(-8,8) for y in(-3,3)]+[box((x,y,5.58),(2.2,.8,.05),'lampglow',.01,1) for x in(-9,-3,3,9) for y in(-4,4)]
    for x in(-8,0,8): b+=[box((x,0,.12),(1.6,8.6,.24),'concrete',.05,2)]
    join(b,'canopy')
    b=[box((0,0,.95),(.9,.55,1.5),'white',.05,2),box((0,0,1.95),(.95,.6,.5),'green',.05,2),box((0,.29,1.45),(.6,.03,.32),'screen',.01,1),box((0,-.29,1.45),(.6,.03,.32),'screen',.01,1),tube([(.48,.0,1.5),(.62,.05,1.0),(.6,.1,.5),(.52,.1,1.1)],.022,'rubber',8),box((.5,.08,1.2),(.07,.1,.26),'dark',.02,1)]; join(b,'pump')
    b=[box((0,0,2),(18,9,4),'plaster',.02,1),box((0,4.52,1.7),(13,.14,2.7),'window',.01,1),box((0,4.6,3.6),(18.2,.3,1.1),'green',.03,1),box((0,4.78,3.6),(6,.06,.7),'white',.01,1),box((0,0,4.1),(18.3,9.3,.2),'concrete',.01,1)]+[box((x,4.55,1.7),(.08,.2,2.7),'white',.005,1) for x in(-6.5,-3.9,-1.3,1.3,3.9,6.5)]; join(b,'store')
    # pedagio: 4 cabines ao longo do X; estrada passa em Y
    b=[box((0,0,6),(30,9,.9),'white',.06,2),box((0,0,6),(30.1,9.1,.35),'yellow',.02,1)]
    for x in(-12.6,-6.3,0,6.3,12.6): b+=[box((x,0,.15),(1.5,11,.3),'concrete',.06,2),box((x,0,1.55),(1.1,2.2,2.5),'white',.04,1),box((x,0,1.9),(1.16,1.6,1),'window',.02,1),box((x,3,3),(.35,.35,5.4),'white',.03,1),box((x,-3,3),(.35,.35,5.4),'white',.03,1),box((x,5.3,.6),(.7,.5,.9),'yellow',.08,2),box((x,-5.3,.6),(.7,.5,.9),'yellow',.08,2)]
    b+=[box((x,4.4,5.2),(1.1,.1,.6),'green',.02,1) for x in(-9.4,-3.1,3.1,9.4)]; join(b,'toll')
    b=[box((1.95 ,0,0),(3.9,.07,.12),'white',.01,1)]+[box((.6+i*.9,0,0),(.42,.075,.125),'red',.008,1) for i in range(4)]+[box((-.12,0,0),(.5,.2,.24),'yellow',.03,1)]; join(b,'toll_arm')
    b=[box((0,0,2),(14,8,4),'plaster',.02,1),box((0,4.05,1.8),(9,.14,2),'window',.01,1),box((0,0,4.15),(15,9.4,.4),'blue',.03,1),box((0,4.75,4.15),(15.05,.1,.2),'yellow',.01,1),box((0,10,5),(16,11,.5),'white',.04,1),box((0,10,5),(16.1,11.1,.2),'blue',.01,1)]+[box((x,14.5,2.4),(.4,.4,4.8),'white',.03,1) for x in(-7,7)]+[cyl((-9,5,5),.06,10,'white','Z',10)]; join(b,'prf')
    b=[box((0,0,3.4),(26,16,6.8),'window',.03,1),box((0,0,7),(27.5,18,.7),'white',.06,2),box((0,0,.2),(28,18.5,.4),'concrete',.04,1),box((0,8.6,6.3),(12,.4,1.5),'red',.05,2)]+[box((x,8.05,3.4),(.12,.12,6.8),'white',.01,1) for x in range(-13,14,2)]+[box((0,8.05,z),(26,.1,.1),'white',.01,1) for z in(2.2,4.4)]; join(b,'dealer')
    b=[box((0,-7.9,3),(22,.2,6),'cmetal',.01,1),box((-10.9,0,3),(.2,16,6),'cmetal',.01,1),box((10.9,0,3),(.2,16,6),'cmetal',.01,1),prism([(-8.4,6.2),(8.6,7.4),(8.6,7.6),(-8.4,6.4)],23,'cmetal'),box((0,8.1,6.5),(22.2,.25,1.3),'yellow',.03,1),box((-8,-6.9,1),(5,1,1),'wood',.02,1),box((6,-6.8,1.2),(2,1,2.4),'red',.04,1)]+[box((x,8,3),(.35,.35,6),'yellow',.02,1) for x in(-10.8,-3.6,3.6,10.8)]+[lathe([(.28,-.13),(.5,-.13),(.52,0),(.5,.13),(.28,.13)],'rubber',20,'Z',(9.6,-6+.0*i,.15+.27*i)) for i in range(5)]; join(b,'garage')
    # marcos
    b=[box((0,0,1.5),(4,4,3),'stone',.05,1),box((0,0,4),(2.6,2.6,2),'stone',.05,1),lathe([(1.5,5),(1.75,6),(1.35,12),(1.25,18),(1.55,22),(1.4,24.5),(.6,25.6),(.55,26.3),(.95,27),(1.0,28.2),(.7,29.3),(0,29.7)],'stone',22,'Z')]
    for s_ in(-1,1): b.append(tube([(s_*.5,0,24),(s_*4,0,24),(s_*9,0,23.8),(s_*12.5,0,23.8)],[1.3,1.15,.85,.35],'stone',14)); b.append(prism([(-.55,0),(.55,0),(.4,-3.4),(-.4,-3.6)],2.6,'stone',1,.1,2,x=s_*8)); b[-1].data.transform(Matrix.Translation((0,0,23.6)))
    join(b,'cristo')
    b=[box((0,0,3),(100,34,2),'white',.1,1),box((0,0,1),(90,28,2),'window',.05,1),box((-4,-14,46),(7,16,88),'window',.1,1),box((6,-14,46),(7,16,88),'window',.1,1),box((1,-14,42),(3,6,8),'white',.05,1),lathe([(17,4),(16,6.4),(12,9),(6,10.6),(0,11)],'white',40,'Z',(-30,0,0)),lathe([(8,4),(13,6),(18,9),(21,11.5),(20.4,11.7),(16,9.4),(0,8)],'white',40,'Z',(28,0,0))]+[box((x,-5.9,z),(7.1,.2,.5),'white',.01,1) for x in(-4,6) for z in range(6,90,4)]; join(b,'congresso')
    b=[box((0,0,14),(70,28,12),'window',.05,1),box((0,0,8.4),(71,28,1),'concrete',.05,1),box((0,0,20.4),(71,28,1),'concrete',.05,1)]+[box((x,y,12),(2.4,3,24),'red',.08,1) for x in(-37,37) for y in(-11,11)]+[box((0,y,23),(76,3,2.6),'red',.08,1) for y in(-11,11)]; join(b,'masp')
    b=[lathe([(9,0),(8.5,3),(0,3)],'stone',8,'Z'),lathe([(3,3),(2.2,20),(2.9,20.3),(2.9,21),(1.5,21),(1.5,23.5),(1.8,23.6),(0,25.4)],'white',24,'Z')]+[lathe([(3.02-.047*(z-3),z),(3.02-.047*(z-.6),z+2.4)],'dark',24,'Z') for z in(6,11,16)]+[cyl((0,0,22.3),.9,2,'lampglow','Z',16)]; join(b,'farol')
def props():
    b=[lathe([(.17,0),(.11,9.5),(0,9.5)],'concrete',10,'Z'),box((0,0,8.9),(2.4,.1,.12),'wood',.01,1),box((0,0,8.1),(1.6,.1,.1),'wood',.01,1)]+[cyl((x,0,9.05),.04,.2,'white','Z',8) for x in(-1.1,-.4,.4,1.1)]+[cyl((.32,0,7.2),.24,.8,'metal','Z',12)]; join(b,'pole')
    b=[lathe([(.14,0),(.12,.3),(.07,.35),(.05,8),(0,8)],'metal',10,'Z'),tube([(0,0,7.8),(0,.5,8.4),(0,1.6,8.6),(0,2.3,8.6)],.04,'metal',8),box((0,2.4,8.58),(.3,.8,.12),'metal',.03,1),box((0,2.45,8.51),(.24,.6,.03),'lampglow',.005,1)]; join(b,'lamp')
    b=[box((x,0,3.6),(.28,.28,7.2),'metal',.02,1) for x in(-9,9)]+[box((0,0,z),(18.2,.16,.16),'metal',.01,1) for z in(6.2,7.2)]+[tube([(-9+i*1.5,0,6.2),(-8.25+i*1.5,0,7.2),(-7.5+i*1.5,0,6.2)],.035,'metal',5) for i in range(12)]; join(b,'gantry')
    b=[cyl((x,0,1.5),.045,3,'metal','Z',8) for x in(-1.3,1.3)]+[box((0,.06,2.6),(3.6,.05,1.7),'green',.02,1)]; join(b,'sign_green')
    b=[cyl((0,0,1.2),.04,2.4,'metal','Z',8),lathe([(0,0),(.45,0),(.45,.03),(0,.03)],'red',24,'Y',(0,.04,2.3)),lathe([(0,0),(.36,0),(.36,.036),(0,.036)],'white',24,'Y',(0,.04,2.3))]; join(b,'sign_speed')
    b=[cyl((0,0,1.2),.04,2.4,'metal','Z',8),box((0,.05,2.2),(.72,.03,.72),'yellow',.02,1,('Y',.785)),tube([(-.1,.08,1.95),(-.05,.08,2.15),(.1,.08,2.25),(.08,.08,2.45)],.03,'dark',5)]; join(b,'sign_curve')
    pr=[(0,.45),(.03,.52),(0,.6),(.0,.64),(.03,.72),(0,.8)]; b=[prism(pr+[(y-.012,z) for y,z in pr[::-1]],4,'cmetal'),box((-1,-.08,.4),(.1,.12,.8),'metal',.01,1),box((1,-.08,.4),(.1,.12,.8),'metal',.01,1),box((0,.04,.62),(.1,.02,.08),'yellow',.004,1)]; join(b,'rail')
    b=[prism([(-.3,0),(-.3,.08),(-.14,.3),(-.09,.82),(.09,.82),(.14,.3),(.3,.08),(.3,0)],4.02,'concrete')]; join(b,'jersey')
    b=[box((-2,0,.65),(.12,.12,1.3),'wood',.02,1)]+[cyl((0,0,z),.006,4,'metal','X',4) for z in(.35,.7,1.05)]; join(b,'fence')
    b=[box((x,0,3),(.25,.25,6),'metal',.02,1) for x in(-3,3)]+[box((0,0,6.6),(9,.3,3.6),'metal',.03,1),box((0,.17,6.6),(8.7,.04,3.3),'white',.01,1),box((0,.7,8.7),(7,.12,.1),'lampglow',.01,1)]; join(b,'billboard')
    b=[box((0,0,.03),(.42,.42,.06),'dark',.02,1),lathe([(.15,.05),(.03,.72),(0,.72)],'red',14,'Z'),lathe([(.112,.3),(.085,.46)],'white',14,'Z')]; join(b,'cone')
    b=[box((0,-.9,1.3),(4,.08,2.4),'window',.01,1),box((0,0,2.6),(4.6,2.2,.14),'blue',.03,1),box((0,-.5,.5),(3.2,.4,.07),'wood',.01,1)]+[box((x,.8,1.3),(.1,.1,2.6),'metal',.01,1) for x in(-2,2)]; join(b,'busstop')
    b=[cyl((0,0,2.8),.07,5.6,'metal','Z',10),tube([(0,0,5.5),(0,2,5.8),(0,4,5.8)],.05,'metal',8),box((0,4,5.4),(.32,.3,1),'dark',.03,1)]+[lathe([(.0,0),(.1,0),(.1,.03),(0,.04)],m,14,'X',(.16,4,5.7-.3*i)) for i,m in enumerate(('red','yellow','green'))]; join(b,'tlight')
    b=[lathe([(2.1,0),(1.3,60),(0,60)],'white',20,'Z'),box((0,.8,61),(3,6.5,3.2),'white',.5,3)]; join(b,'turb_tower')
    b=[lathe([(1.5,-1.2),(1.5,.6),(.9,1.6),(0,2)],'white',16,'Y')]
    for i in range(3): p=prism([(-.18,0),(.18,0),(.9,5),(.5,12),(.12,29),(-.05,29),(-.45,12),(-.6,5)],.35,'white',.3); p.data.transform(Matrix.Rotation(i*2.0944,4,'Y')@Matrix.Rotation(math.pi/2,4,'Z')@Matrix.Translation((0,0,.6))); b.append(p)
    join(b,'turb_blade')
    def quadruped(nm,L,h,r,m,horn,leg=.09):
        b=[tube([(0,-L*.55,h),(0,-L*.45,h+.02),(0,-L*.1,h-.03),(0,L*.3,h+.02),(0,L*.45,h+.08)],[r*.6,r,r*1.05,r,r*.6],m,12),tube([(0,L*.4,h+.1),(0,L*.6,h+.32*r/.38),(0,L*.72,h+.42*r/.38)],[r*.6,r*.45,r*.42],m,10),tube([(0,L*.66,h+.45*r/.38),(0,L*.8,h+.34*r/.38),(0,L*.93,h+.16*r/.38)],[r*.42,r*.38,r*.26],m,10)]
        for x in(-1,1):
            for y in(-.38,.32): b.append(tube([(x*r*.55,L*y,h),(x*r*.55,L*y,h*.5),(x*r*.55,L*y-.02,0.0)],[leg*1.7,leg,leg*.8],m,7))
            b.append(box((x*r*.55,L*.68,h+.52*r/.38),(.18*r/.38,.05,.09),m,.02,1))
            if horn: b.append(tube([(x*.1,L*.68,h+.55),(x*.28,L*.7,h+.68),(x*.32,L*.72,h+.85)],[.035,.025,.008],'white',6))
        if horn: b.append(lathe([(0,-.16),(.2,-.05),(.18,.08),(0,.16)],m,10,'Y',(0,L*.32,h+r*.95)))
        b.append(tube([(0,-L*.55,h+r*.4),(0,-L*.62,h),(0,-L*.6,h*.5)],[.03,.02,.035],m,6)); join(b,nm)
    quadruped('cow',2.1,1.15,.38,'fur',1); quadruped('capybara',1.0,.42,.21,'fur2',0,.045)
    random.seed(4)
    for i in range(3):
        bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=3,radius=1)
        from mathutils import noise as N
        for v in bm.verts: v.co*=1+.45*N.noise(v.co*1.1+Vector((i*7,0,0)))+.12*N.noise(v.co*3.5); v.co.z*=.7
        join([obj(bm,'r','stone')],'rock%d'%i)
    bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=2,radius=.6)
    for v in bm.verts: v.co.z=v.co.z*1.7+.5; v.co*=1+.3*N.noise(v.co*2)
    join([obj(bm,'t','earth')],'cupim'); join([cyl((0,0,.7),.7,1.4,'yellow','X',20,bev=.05)],'hay')
    b=[box((0,0,.07+.0),(1.2,1,.1),'wood',.01,1)]+[box((x,y,.45),(.55,.45,.6),'wood',.02,1) for x in(-.29,.29) for y in(-.24,.24)]; join(b,'pallet')
    b=[prism([(-2.6,.2),(2.6,.35),(2.9,.6),(-2.7,.45)],1.4,'wood',1,.05,1),cyl((0,.6,2.6),.05,4.4,'wood','Z',8),prism([(.55,.9),(.6,4.6),(-1.9,1.1)],.03,'white')]; join(b,'jangada')
    b=[box((0,0,.55),(.75,.75,1.1),'red',.05,1)]; join([lathe([(.29,0),(.31,.02),(.29,.3),(.31,.32),(.29,.6),(.31,.62),(.29,.88),(0,.88)],'blue',18,'Z')],'barrel'); bpy.data.objects.remove(b[0])
def cars():
    COL.update(carpaint=(.7,.7,.72,1))
    def car(nm,L,W,low,gh,ax,H,extra=None,ws=None):
        """low=perfil inferior, gh=perfil da cabine (y,z)"""
        a=prism(low,W,'carpaint',.96,.09,3); 
        for y in ax: c=cyl((0,y,.34),.42,W+1,'black','X',24); a.data.materials.clear(); a.data.materials.append(mat('carpaint')); a.data.materials.append(mat('black')); c.data.materials.clear(); [c.data.materials.append(mat(q)) for q in('carpaint','black')]; [setattr(p,'material_index',1) for p in c.data.polygons]; boolean(a,c)
        g=prism(gh,W*.93,'carpaint',.8,.08,3); gi=prism(inset(gh,.075),W*.955,'glass',.8,.02,1); zz=sum(z for _,z in gh)/len(gh); f=prism([(y*.955+.0,z) for y,z in inset(gh,.09)],W*.7,'glass',.86); f.data.transform(Matrix.Translation((0,0,0))); y0=min(y for y,_ in gh);y1=max(y for y,_ in gh)
        fr=prism(gh,W*.74,'glass',.8,.02,1); fr.data.transform(Matrix.Scale(1.012,4,(0,1,0))); 
        b=[a,g,gi,fr]; bpy.data.objects.remove(f)
        yf=max(y for y,_ in low); yr=min(y for y,_ in low); 
        for s in(-1,1):
            b+=[box((s*(W/2-.27),yf-.07,.68),(.4,.2,.16),'head',.04,2),box((s*(W/2-.22),yr+.05,.78),(.3,.14,.18),'tail',.03,1),box((s*(W/2-.09),yf-.17,.62),(.14,.16,.08),'blink_l' if s<0 else 'blink_r',.02,1),box((s*(W/2-.1),yr+.07,.64),(.14,.12,.08),'blink_l' if s<0 else 'blink_r',.02,1),box((s*(W/2+.07),(max(y for y,z in gh)*.55+.1),.98),(.2,.1,.13),'carpaint',.04,2)]
        b+=[box((0,yf-.02,.5),(W*.6,.08,.16),'black',.03,1),box((0,yf+.02,.38),(.42,.02,.12),'plate',.003,1),box((0,yr-.01,.55),(.42,.03,.12),'plate',.003,1),box((0,0,.24),(W*.8,L*.86,.1),'black',.02,1)]
        if extra: b+=extra
        join(b,nm)
    car('hatch',3.9,1.7,[(-1.9,.3),(1.95,.28),(1.97,.62),(1.6,.8),(.85,.92),(-1.88,.95)],[(.95,.88),(.35,1.42),(-.4,1.48),(-1.5,1.42),(-1.85,.92)],(1.22,-1.22),1.48)
    car('sedan',4.5,1.78,[(-2.2,.3),(2.25,.28),(2.27,.62),(1.85,.8),(1.0,.92),(-1.5,.98),(-2.2,.95)],[(1.1,.88),(.45,1.4),(-.4,1.46),(-1.0,1.4),(-1.75,.96)],(1.4,-1.35),1.46)
    car('suv',4.4,1.85,[(-2.15,.36),(2.15,.34),(2.17,.85),(1.85,1.0),(1.0,1.1),(-2.15,1.1)],[(1.1,1.05),(.55,1.66),(-.4,1.72),(-1.8,1.68),(-2.1,1.08)],(1.35,-1.35),1.72)
    car('pickup',5.1,1.88,[(-2.5,.42),(2.5,.38),(2.52,.95),(2.1,1.08),(1.2,1.12),(-2.5,1.1)],[(1.25,1.08),(.7,1.7),(-.1,1.76),(-.75,1.7),(-.85,1.08)],(1.6,-1.55),1.76,[box((0,-1.7,1.115),(1.5,1.4,.03),'black',.01,1)])
    car('kombi',4.3,1.74,[(-2.1,.34),(2.0,.32),(2.12,.7),(2.08,1.12),(-2.1,1.12)],[(2.06,1.1),(1.72,1.85),(1.3,1.95),(-1.9,1.95),(-2.08,1.1)],(1.25,-1.2),1.95,[lathe([(0,0),(.17,0),(.17,.03),(.13,.03),(.12,.01),(0,.01)],'white',20,'Y',(0,2.1,.95))])
    b=[prism([(-6,.42),(5.9,.42),(6.05,1.2),(5.75,3.2),(5.3,3.35),(-5.9,3.35),(-6.05,3.1)],2.5,'carpaint',.96,.13,4)]
    for s in(-1,1): b+=[box((s*1.225,-.5,2.35),(.06,9.6,1.05),'glass',.05,2),box((s*1.24,0,1.15),(.03,11.4,.35),'white',.005,1),box((s*.95,6.0,.85),(.36,.12,.2),'head',.03,1),box((s*1.05,-6.03,1.0),(.22,.08,.5),'tail',.02,1),box((s*1.05,-6.03,1.45),(.22,.08,.2),'blink_l' if s<0 else 'blink_r',.02,1),box((s*1.38,5.9,2.4),(.2,.12,.42),'black',.04,1)]
    b+=[box((0,5.93,2.2),(2.25,.2,1.5),'glass',.08,3,('X',.12)),box((0,5.72,3.1),(1.7,.16,.24),'lampglow',.02,1),box((0,0,3.42),(1.6,2.4,.24),'white',.06,2),box((0,0,.4),(2.2,11,.2),'black',.02,1)]
    for y in(3.8,-3.6): b+=[cyl((s*1.235,y,.55),.6,.05,'black','X',26) for s in(-1,1)]
    join(b,'bus')
    p=[(.19,-.09),(.3,-.1),(.335,-.08),(.34,0),(.335,.08),(.3,.1),(.19,.09)]; join([lathe(p,'rubber',26),lathe([(.21,-.08),(.2,.06),(.06,.07),(.05,.1),(0,.1)],'metal',26)]+[box((.075,.12*math.cos(a),.12*math.sin(a)),(.04,.05,.16),'metal',.01,1,('X',a)) for a in [i*1.2566 for i in range(5)]],'cwheel')
def human():
    P=dict(hips=((0,0,.95),(0,0,1.08)),spine=((0,0,1.08),(0,0,1.45)),head=((0,0,1.48),(0,0,1.78)))
    for s,n in((-1,'L'),(1,'R')): P.update({'arm'+n:((s*.2,0,1.42),(s*.23,0,1.14)),'fore'+n:((s*.23,0,1.14),(s*.24,0,.88)),'hand'+n:((s*.24,0,.88),(s*.24,0,.78)),'leg'+n:((s*.1,0,.95),(s*.1,0,.5)),'shin'+n:((s*.1,0,.5),(s*.1,0,.08))})
    par=dict(spine='hips',head='spine',armL='spine',armR='spine',foreL='armL',foreR='armR',handL='foreL',handR='foreR',legL='hips',legR='hips',shinL='legL',shinR='legR')
    parts=[]
    def add(o,b): o['b']=b; o.vertex_groups.new(name=b).add(range(len(o.data.vertices)),1,'REPLACE'); parts.append(o); boxuv(o)
    def lim(a,b,r0,r1,m,bn,n=10): 
        a,b=Vector(a),Vector(b); d=(b-a).normalized(); add(tube([a-d*r0*.7,a-d*r0*.3,a,a.lerp(b,.4),b,b+d*r1*.3,b+d*r1*.6],[r0*.4,r0*.85,r0,r0*1.02,r1,r1*.85,r1*.35],m,n),bn)
    def flat(o,ky,c=0): o.data.transform(Matrix.Translation((0,c,0))@Matrix.Scale(ky,4,(0,1,0))@Matrix.Translation((0,-c,0))); return o
    import hands as HD
    def addhand(s,n,b):
        ps,rel,_=HD.hand(.0034,420,False); h=ps[0]
        for v,c in zip(h.data.vertices,rel): v.co=c
        # mao esquerda (+Y dedos, -Z palma, +X polegar) para braco caido: dedos para baixo, palma para a coxa
        h.data.transform(Matrix(((0,0,-1,0),(1,0,0,0),(0,-1,0,0),(0,0,0,1))))
        if s>0: h.data.transform(Matrix.Scale(-1,4,(1,0,0))); h.data.flip_normals()
        h.data.transform(Matrix.Translation((b[0],0,b[2]-.01))); add(h,'hand'+n)
    add(flat(tube([(0,0,.86),(0,0,.92),(0,0,1.02),(0,0,1.1)],[.12,.17,.165,.15],'jeans',16),.7),'hips')
    add(flat(tube([(0,0,1.04),(0,0,1.12),(0,0,1.28),(0,0,1.4),(0,0,1.46),(0,0,1.5)],[.155,.16,.185,.2,.13,.06],'shirt',18),.62),'spine')
    lim((0,0,1.46),(0,0,1.55),.055,.05,'skin','head')
    add(lathe([(0,1.53),(.05,1.535),(.078,1.57),(.092,1.63),(.095,1.69),(.082,1.75),(.045,1.785),(0,1.79)],'skin',18,'Z',(0,.01,0)),'head'); add(box((0,.105,1.645),(.028,.04,.045),'skin',.012,2),'head')
    add(lathe([(.1,1.69),(.105,1.71),(.098,1.76),(.06,1.805),(0,1.815)],'hair',18,'Z',(0,-.005,0)),'head'); add(box((0,.1,1.715),(.15,.13,.015),'hair',.007,1),'head')
    for s,n in((-1,'L'),(1,'R')):
        a,b=P['arm'+n]; lim(a,b,.062,.047,'shirt','arm'+n); a,b=P['fore'+n]; A,B=Vector(a),Vector(b); add(tube([A-Vector((0,0,-.03)),A,A.lerp(B,.12),A.lerp(B,.3),A.lerp(B,.6),A.lerp(B,.88),B,B-Vector((0,0,.02))],[.03,.041,.045,.046,.038,.029,.027,.024],'skin',16),'fore'+n); add(tube([A-Vector((0,0,.0)),A-Vector((0,0,.055))],[.052,.054],'shirt',16),'fore'+n); addhand(s,n,b)
        a,b=P['leg'+n]; lim(a,b,.092,.062,'jeans','leg'+n,12); a,b=P['shin'+n]; lim(a,b,.062,.048,'jeans','shin'+n,12); add(box((a[0],.05,.045),(.095,.27,.09),'shoe',.035,3),'shin'+n)
    m=join(parts,'Human',smooth=50)
    ad=bpy.data.armatures.new('Rig'); ar=bpy.data.objects.new('Rig',ad); bpy.context.scene.collection.objects.link(ar); bpy.context.view_layer.objects.active=ar; bpy.ops.object.mode_set(mode='EDIT')
    for k,(a,b) in P.items(): e=ad.edit_bones.new(k); e.head=a; e.tail=b; 
    for k,v in par.items(): ad.edit_bones[k].parent=ad.edit_bones[v]
    for e in ad.edit_bones: e.roll=0
    bpy.ops.object.mode_set(mode='OBJECT'); m.parent=ar; mo=m.modifiers.new('a','ARMATURE'); mo.object=ar
def trees():
    """cartoes de folha com normais esfericas; cor de vertice R=peso do vento G=fase B=AO"""
    AT={0:(0,.5),1:(.5,.5),2:(0,0),3:(.5,0)}
    def cards(L,center,spread=1.):
        V=[];F=[];U=[];Nn=[];C=[]
        for (c,sz,nr,kind,up,ph) in L:
            c=Vector(c); n=Vector(nr).normalized(); u=Vector(up); u=(u-n*u.dot(n)).normalized(); r=u.cross(n); i=len(V); w,h=(sz,sz) if not isinstance(sz,tuple) else sz
            if kind in(2,3): q=[c-r*w/2,c+r*w/2,c+r*w/2+u*h,c-r*w/2+u*h]
            else: q=[c-r*w/2-u*h/2,c+r*w/2-u*h/2,c+r*w/2+u*h/2,c-r*w/2+u*h/2]
            ou,ov=AT[kind]; V+=q; F.append((i,i+1,i+2,i+3)); U+=[(ou+.004,ov+.004),(ou+.496,ov+.004),(ou+.496,ov+.496),(ou+.004,ov+.496)]
            for j,p in enumerate(q): d=(p-Vector(center)); d.z*=1.3; Nn.append((d.normalized()+Vector((0,0,.35))).normalized()); C.append(((1. if kind not in(2,3) else (0. if j<2 else 1.)),ph,min(1,.45+.55*min(1,d.length/spread)),1))
        me=bpy.data.meshes.new('leaf'); me.from_pydata([tuple(v) for v in V],[],F); l=me.uv_layers.new(name='UVMap'); a=me.color_attributes.new('Color','FLOAT_COLOR','POINT')
        for p in me.polygons:
            for li in p.loop_indices: l.data[li].uv=U[me.loops[li].vertex_index]
        for i,c in enumerate(C): a.data[i].color=c
        me.normals_split_custom_set_from_vertices(Nn); me.materials.append(mat('leaf')); o=bpy.data.objects.new('leaf',me); o['uv']=1; bpy.context.scene.collection.objects.link(o); return o
    def fin(nm,wood,leaves):
        for o in wood:
            boxuv(o); a=o.data.color_attributes.new('Color','FLOAT_COLOR','POINT')
            for i,v in enumerate(o.data.vertices): a.data[i].color=(0,.5,1,1)
        os_=wood+leaves; bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in os_]; bpy.context.view_layer.objects.active=os_[0]; 
        for o in wood: 
            for p in o.data.polygons: p.use_smooth=True
        if len(os_)>1: bpy.ops.object.join()
        bpy.context.view_layer.objects.active.name=nm; bpy.context.view_layer.objects.active.data.name=nm
    R=random.Random(11)
    def rd(): 
        v=Vector((R.gauss(0,1),R.gauss(0,1),R.gauss(0,1))); return v.normalized()
    def broad(nm,h,cr,flat_,n,sz,trunk,crook=.3,bn=5,seed=0,fork=.45):
        R.seed(seed); w=[]; L=[]; top=h-cr*flat_*.7; p=[Vector((0,0,-.3))]; k=6
        for i in range(1,k+1): p.append(Vector((R.uniform(-1,1)*crook*i/k,R.uniform(-1,1)*crook*i/k,top*fork*i/k)))
        w.append(tube(p,[trunk*(1.35 if i==0 else 1-.35*i/k) for i in range(k+1)],'bark',8)); ends=[]
        for i in range(bn):
            a=i*2*math.pi/bn+R.uniform(-.4,.4); e=Vector((math.cos(a)*cr*R.uniform(.45,.7),math.sin(a)*cr*R.uniform(.45,.7),top+cr*flat_*R.uniform(-.1,.5))); m=p[-1].lerp(e,.5)+Vector((R.uniform(-.2,.2),R.uniform(-.2,.2),.25)); w.append(tube([p[-1]-Vector((0,0,.15)),m,e],[trunk*.55,trunk*.34,trunk*.12],'bark',6)); ends.append(e)
        ends.append(Vector((0,0,top+cr*flat_*.5))); c=Vector((0,0,top))
        for i in range(n):
            b=ends[i%len(ends)]; d=rd(); d.z*=flat_; q=b+d*cr*.55*R.uniform(.55,1); out=(q-c).normalized(); L.append((q,sz*R.uniform(.8,1.25),(out+rd()*.7),0,rd(),R.random()))
        fin(nm,w,[cards(L,c,cr*1.1)])
    broad('ipe',8,3.0,.75,95,1.9,.2,seed=2); broad('amazon',24,6.5,.55,130,4.2,.55,.5,6,seed=3,fork=.75); broad('mata',13,4.2,.75,120,2.8,.32,seed=5,fork=.55); broad('cerrado',5,2.4,.55,60,1.6,.16,.9,5,seed=8); broad('eucalipto',17,2.6,1.7,75,2.2,.2,.3,5,seed=12,fork=.6); broad('caatinga',3.6,1.9,.6,34,1.1,.09,.6,6,seed=15,fork=.3)
    R.seed(1); L=[]
    for i in range(16): d=rd(); d.z=abs(d.z)*.7; L.append((d*.55+Vector((0,0,.35)),R.uniform(.9,1.3),d+rd()*.4,0,rd(),R.random()))
    fin('bush',[],[cards(L,(0,0,0),1.)])
    # araucaria
    w=[tube([(0,0,-.3),(.05,0,5),(0,.05,11),(0,0,15.5)],[.42,.34,.27,.1],'bark',9)]; L=[]
    for ly,(z,r_,n) in enumerate(((11,3.6,9),(12.4,4.4,11),(13.7,4.6,11),(15,3.6,9))):
        for i in range(n): a=i*2*math.pi/n+ly*.3; e=Vector((math.cos(a)*r_,math.sin(a)*r_,z+.9)); w.append(tube([(0,0,z-.3),Vector((math.cos(a)*r_*.55,math.sin(a)*r_*.55,z-.2)),e],[.09,.06,.03],'bark',5)); L+=[(e,1.9,(math.cos(a)*.3,math.sin(a)*.3,1),1,(1,0,0),R.random()),(e+Vector((0,0,.1)),1.7,(math.cos(a),math.sin(a),.15),1,(0,0,1),R.random())]
    fin('araucaria',w,[cards(L,(0,0,12),4.5)])
    def palm(nm,h,r,n,l,wd,lean,seed):
        R.seed(seed); w=[tube([(0,0,-.3),(lean*.25,0,h*.35),(lean*.6,0,h*.7),(lean,0,h)],[r*1.5,r,r*.9,r*.8],'bark',9)]; L=[]; T=Vector((lean,0,h))
        me=[]
        for i in range(n):
            a=i*2.39996; el=1.15-1.5*i/n; d=Vector((math.cos(a)*math.cos(el),math.sin(a)*math.cos(el),math.sin(el))); g=Vector((-math.sin(a),math.cos(a),0)); nn=g.cross(d); L.append((T,(wd,l),nn if nn.z>0 else -nn,2,d,R.random()))
        # curva: subdivide as folhas e dobra
        o=cards(L,T-Vector((0,0,1.5)),l); bm=bmesh.new(); bm.from_mesh(o.data); 
        es=[e for e in bm.edges if abs((e.verts[0].co-e.verts[1].co).length-l)<.05]; bmesh.ops.subdivide_edges(bm,edges=es,cuts=3,use_grid_fill=False); 
        for v in bm.verts: d=(v.co-T).length/l; v.co.z-=.55*l*d*d*.8
        bm.to_mesh(o.data); bm.free(); fin(nm,w,[o])
    palm('coqueiro',9,.17,20,4.2,1.5,1.6,3); palm('carnauba',10,.18,26,1.9,1.9,0,4); palm('acai',12,.09,12,3.2,1.2,.6,5)
    # mandacaru
    w=[tube([(0,0,-.2),(0,0,1),(0,0,4.4)],[.2,.19,.12],'cactus',8)]
    for i in range(6): a=i*1.05; z=1.1+.33*i; w.append(tube([(0,0,z),(math.cos(a)*.5,math.sin(a)*.5,z+.1),(math.cos(a)*.75,math.sin(a)*.75,z+.55),(math.cos(a)*.78,math.sin(a)*.78,z+1.8)],[.1,.12,.12,.07],'cactus',7))
    fin('mandacaru',w,[])
    # capim, lavoura
    R.seed(2)
    def tuft(nm,n,s,r): fin(nm,[],[cards([((R.uniform(-r,r),R.uniform(-r,r),-.03),(s*R.uniform(.8,1.2),s*R.uniform(.8,1.2)),(math.cos(a),math.sin(a),.12),3,(0,0,1),R.random()) for a in [i*math.pi/n for i in range(n)]],(0,0,-1.5),2)])
    tuft('grass',3,.75,.12); tuft('cana',5,2.9,.5)
    fin('soja',[],[cards([((R.uniform(-.35,.35),R.uniform(-.9,.9),.35),R.uniform(.75,1.),rd()+Vector((0,0,.9)),0,rd(),R.random()) for i in range(9)],(0,0,-1),2)])
    # LOD distante: 3 cartoes cruzados grandes
    for nm,h,r_,k in(('far_broad',1.,.46,0),):
        L=[((0,0,.62),(.95,.78),(math.cos(a),math.sin(a),.05),0,(0,0,1),.5) for a in(0,1.047,2.094)]+[((0,0,.62),(.9,.9),(0,0,1),0,(1,0,0),.5)]; w=[tube([(0,0,0),(0,0,.5)],[.03,.02],'bark',4)]; fin(nm,w,[cards(L,(0,0,.4),.5)])
{'buildings':buildings,'props':props,'cars':cars,'human':human,'trees':trees}[WHICH]()
export(f'{OUT}/{WHICH}.glb',vc=WHICH=='trees')

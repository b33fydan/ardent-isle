"""Build the two paper birds. Coordinates are in each character's rest pose."""
import math
import random
from paper import Paper, vec as v, unit, X, Y, Z, TAU

rng = random.Random(106)
red = ['c41f30','af102a','ef3433','a21936','e12b2c']
flame = ['ffb226','fa6932','ff941c','f65818','ffc440']
gold = ['f6aa25','ffc736','e8911a','ffc93e','efa135']

def wing(m, side, tag):
    def point(x,y,z):
        return v(side*x,y,z)
    arm, fan = 'Arm'+tag, 'Fan'+tag
    m.part(arm,point(.82,.52,0))
    m.path([point(.7,.31,0),point(2.45,.64,-.33),point(4.2,1.59,-.55),point(5.55,2.37,-.35)],
           [(.7,.84),(.72,.74),(.6,.65),(.15,.26)],'ae172a',8,Y)
    m.part(fan,point(3.87,1.49,-.55),arm)
    # Each flight feather has its own pivot and a warmer underlayer.
    for i in range(16):
        t=i/15
        a = point(3.1+1.75*t,.82+1.33*t,-.52)
        b = point(4.96+6.36*math.sin(t*1.5),-1.78+7.05*t**1.6+.22*math.sin(i*2),-1.38+t*.72)
        m.part('Quill'+tag+str(i),a,fan)
        m.plume(a,b,.76+.32*t,flame[(i+2)%5],curl=side*.18,lift=.115)
        m.plume(a+Z*.10,b*.85+a*.15+Y*.15+Z*.12,.79+.13*t,
                ['b52129','dc3222','ff6225','ed3d1f'][i%4],curl=side*.16)
        if i%3==0:
            start=b*.65+a*.35+Z*.18
            m.part('Cinder'+tag+str(i),start,'Quill'+tag+str(i),True)
            m.plume(start,b+point(.52,.35,.22),.13,'ffb526',curl=side*.64,split=False)
    m.part('Vaning'+tag,point(3.88,1.52,-.51),fan)
    for row in range(3):
        for i in range(15-row):
            t=i/(14-row)
            a=point(2.3+t*2.14,.7+1.32*t,-.32+row*.19)
            b=point(3.72+5.52*math.sin(1.52*t)-row*.54,
                    -1.47+5.66*t**1.38+.33*row+rng.uniform(-.15,.18),-.17+.15*t+.22*row)
            color=rng.choice(red if row else ['fd7121','ff9c20','ffbd2a','ff7e1f'])
            m.plume(a,b,.83-row*.075,color,curl=side*.14)
    m.part('Mantle'+tag,point(.94,.46,.15),arm)
    for row in range(4):
        for i in range(13):
            t=i/12
            x=.8+t*3.97
            h=.58+.16*t+1.55*t*t
            a=point(x,h+.26,.24+.16*row)
            b=point(x+.21+t*1.63+row*.17,h-2.39+.71*row+.88*t+rng.uniform(-.14,.14),
                    .32+.19*row+.32*(1-t))
            tint = rng.choice(red)
            if row==0 and i%5:
                tint = ['f5540f','ff971d','ffb533'][i%3]
            m.plume(a,b,.74-row*.057,tint,curl=-side*.1)
    for i in range(10):
        t=i/9
        a=point(.82+3.4*t,.76+1.2*t*t,.76)
        m.plume(a,a+point(.74+.8*t,.43+.83*t,.22),.52,red[i%5],curl=side*.11)

def phoenix():
    m=Paper()
    m.oval((0,0,0),(1.43,1.85,1.22),'a01825',12)
    for layer in range(5):
        for i in range(12):
            theta=(i+.5*layer)*TAU/12
            n=v(math.sin(theta),0,math.cos(theta))
            a=n*(1.04-.075*layer)+Y*(1.11-.39*layer)
            b=a+n*(.47+.08*math.sin(i))+v(.15*math.sin(theta),-1.42+rng.random()*.36,-.22)
            m.plume(a,b,.78-.045*layer,rng.choice(red if layer<4 else flame),n,curl=.12)
    for side,tag in [(-1,'L'),(1,'R')]:
        wing(m,side,tag)
        # Tucked ankle, outstretched foot and three individually curved toes.
        pivot=v(side*.82,-.7,.2)
        m.part('Foot'+tag,pivot)
        wrist=v(side*1.98,-1.56,1.68)
        m.path([pivot,v(side*1.31,-1.55,.48),wrist],[.51,.33,.235],['9e2531','ec8b1d'],8)
        for i in range(6):
            theta=TAU*i/6
            d=v(math.cos(theta),0,math.sin(theta))
            m.plume(pivot+d*.26,v(side*1.37,-1.85,.57)+d*.48,.54,red[i%5],d)
        m.oval(wrist,(.42,.29,.38),'f9a020',8)
        for j in [-1,0,1]:
            a=wrist+X*j*.20
            b=wrist+v(j*.51,.09,.52-.12*abs(j))
            c=b+v(j*.13,-.2,.39)
            m.path([a,b,c],[.15,.175,.124],['f9a424','ffba29'],6)
            m.path([c,c+v(.04*j,-.22,.16),c+v(.015*j,-.48,.08),c+v(-.08*j,-.82,-.13)],
                   [.139,.109,.067,.008],['ffdf70','feba2f','e28120'],6)
        m.path([wrist-X*side*.24,wrist+v(-side*.56,.12,.02),wrist+v(-side*.79,-.19,.21)],
               [.17,.11,.008],'ffb528',6)
    # Split tail, steered as a chain behind the body.
    for i in range(13):
        t=(i-6)/6
        a=v(.38*t,-.48,-.65)
        mid=v(3.4*t,-2.45+.54*t*t,-3.7)
        end=v(7.45*t,-4.65+2.6*abs(t)+rng.uniform(-.8,.3),-5.2+1.9*t*t)
        m.part('Train'+str(i),a)
        m.plume(a,mid+v(.65*t,-.6,0),.97,red[i%5],curl=t*.52)
        m.part('Tail'+str(i),mid,'Train'+str(i))
        m.plume(mid+Y*.19,end,.84,flame[i%5],curl=t*.62)
        m.plume(mid+Z*.08,end*.8+mid*.2+Z*.18,.66,red[(i+2)%5],curl=t*.45)

    m.part('Head',(0,.75,1.04))
    m.oval((0,.86,1.67),(1.17,1.07,1.04),'c01b25',10)
    for s in (-1,1):
        for k in range(3):
            for j in range(6):
                a=v(s*(.52+.07*j),.65+.16*j,1.65+.16*k)
                b=v(s*(1.06+.19*j),-.80+.56*j-.05*k,.37+k*.55)
                m.plume(a,b,.56,red[(k+j)%5],curl=s*.15)
        # Golden cheek whiskers and swept ear vanes.
        for j in range(6):
            a=v(s*.45,.58+.08*j,2.29)
            b=v(s*(1.2+j*.163),-.39+j*.505,1.54+j*.093)
            m.plume(a,b,.42-j*.018,['ffc24c','ffb73f','ffcb51','ffdb72','ffbe32','fff1b3'][j],curl=s*.17)
        # Almond-shaped eyes on sloping, forward-facing planes.
        n=unit(v(s*.48,.025,1))
        side=unit(v(s,0,-.48))
        center=v(s*.57,.84,2.62)
        for scale,color,depth in [(1.19,'3c111b',.0),(1,'fff1cb',.038)]:
            points=[(-.43,-.03),(-.15,-.23),(.12,-.21),(.34,-.05),(.44,.30),(.19,.16),(-.21,-.035)]
            rim=[center+scale*(side*x+Y*y)+n*depth for x,y in points]
            m.plate(rim,center+n*(depth+.024),color,n)
        eye=center+side*.018+n*.073-Y*.04
        for radius,depth,color in [(.176,0,'5f2919'),(.122,.04,'1c1023')]:
            m.oval(eye+n*depth,(radius,.036,radius*1.1),color,11,n,side)
        m.oval(eye+n*.092+side*.054+Y*.062,(.045,.021,.048),'fff4ce',7,n,side)
        for j in range(3):
            a=v(s*.07,.72+j*.12,2.99-.07*j)
            b=v(s*(1.62+.22*j),2.06+.47*j,1.83-.13*j)
            m.plume(a,b,.4+j*.04,['9e1121','de2523','f54a20'][j],curl=s*.27,lift=.17)
        m.plume(v(s*.24,1.01,2.82),v(s*1.38,3.05,1.68),.48,'ff8222',curl=s*.3)
    # Central score and crown of long flame tongues.
    for i in range(11):
        t=(i-5)/5
        start=v(t*.56,1.2,2.15-.7*abs(t))
        end=v(t*(1.3+.22*math.cos(i)),3.33+.92*(1-abs(t))+.43*math.sin(i*4),.73+.74*math.sin(i))
        m.part('Crest'+str(i),start,'Head',i%3==1)
        m.plume(start,end,.52,flame[i%5],curl=.3*math.sin(i))
        m.plume(start+Z*.18,end*.78+start*.22+Z*.17,.43,red[i%5],curl=.3*math.sin(i))
    m.part('Mask',(0,1,2.3),'Head')
    for s in (-1,1):
        m.plume(v(s*.11,.73,3.05),v(s*1.49,1.77,2.37),.24,'761020',curl=s*.33)
        m.plume(v(s*.1,.79,3.09),v(s*1.6,1.97,2.33),.29,'dd2323',curl=s*.33)
    m.plume(v(0,.69,3.04),v(0,2.81,1.91),.74,'ed3120',lift=.22)
    m.plume(v(0,.91,3.02),v(-.15,2.54,2.36),.36,'fe6819',lift=.28)
    # Hooked bill with a dark open mouth and articulated lower mandible.
    m.path([(0,.53,2.39),(0,.53,2.93),(0,.32,3.42),(0,.04,3.71),(0,-.34,3.78)],
           [(.59,.37),(.53,.295),(.32,.215),(.18,.125),(.012,.014)],
           ['fbbb22','ffce35','ffad1a','f48a16'],8)
    for s in (-1,1):
        m.oval((s*.266,.69,3.14),(.066,.038,.052),'813112',7)
    m.part('Jaw',(0,.26,2.27),'Head')
    m.path([(0,.27,2.38),(0,-.14,2.69),(0,-.53,2.89),(0,-.66,3.21)],
           [(.51,.21),(.43,.21),(.25,.14),(.045,.04)],'ed8619',8)
    m.path([(0,.27,2.62),(0,-.14,2.92),(0,-.49,3.07)],
           [(.435,.155),(.339,.09),(.111,.042)],'471028',9)
    m.oval((0,-.27,3.01),(.164,.245,.085),'ef5660',8)
    m.save('phoenix')

def hero():
    m=Paper()
    m.part('Coat',(0,.55,0))
    m.oval((0,.93,0),(.582,.68,.58),'ffbb29',10)
    for s in [-1,1]:
        for j in range(4):
            a=v(s*(.26+.06*j),1.07,-.12+.1*j)
            m.plume(a,v(s*(.38+.056*j),.49+.07*j,-.48+.2*j),.305,gold[j],X*s)
    # A fan of scored triangles makes a proud little tail.
    for i in range(7):
        t=(i-3)/3
        a=v(.15*t,.65,-.30)
        b=v(.52*t,1.30-.41*abs(t),-1.05+.16*abs(t))
        m.plume(a,b,.33,gold[i%5],-Z,curl=-t*.12,lift=.29,split=False)
    for s in (-1,1):
        m.part('Boot'+('L' if s<0 else 'R'),(s*.245,.60,0))
        m.path([(s*.22,.66,0),(s*.25,.36,-.068),(s*.28,.12,.025)],[.117,.069,.066],'dc6119',6)
        for j in [-1,0,1]:
            m.path([(s*.28,.12,.019),(s*.28+.065*j,.072,.18),(s*.28+.156*j,.039,.307-.062*abs(j))],
                   [.068,.061,.024],'ef8220',6)
        m.path([(s*.28,.093,.046),(s*.28,.042,-.145)],[.063,.027],'df7425',5)
    m.part('Satchel',(0,1,0),'Coat')
    for s in (-1,1):
        pts=[]
        for i in range(17):
            t=i/16
            pts.append(v(.39-.84*t,1.44-.84*t,s*(.428+.206*math.sin(t*math.pi))))
        for i,(a,b) in enumerate(zip(pts,pts[1:])):
            band=v(.063,-.063,0)
            m.quad(a-band,b-band,b+band,a+band,'532432',Z*s)
            m.quad(a+band,b+band,b+band*1.18,a+band*1.18,'a06141',Z*s)
    m.oval((-.46,.68,-.34),(.16,.18,.157),'793635',6,square=True)
    m.oval((-.53,.724,-.365),(.125,.07,.143),'9a4d2e',6,square=True)
    m.oval((-.645,.695,-.38),(.028,.04,.044),'fab926',6)
    for s in (-1,1):
        m.part('Sleeve'+('L' if s<0 else 'R'),(s*.43,1.24,.01),'Coat')
        a=v(s*.43,1.23,0)
        m.oval(a+v(s*.13,-.18,.076),(.238,.274,.245),'ffbf26',8)
        for j in range(4):
            tip=v(s*(.78-.075*j),.78+.069*j,.009+.141*j)
            m.plume(a+v(s*.13,-.014,.055),tip,.237,gold[j],unit(v(s,0,-.55)),lift=.19,split=False)
    m.part('Head',(0,1.41,0),'Coat')
    m.oval((0,1.76,.035),(.494,.457,.493),'ffcb36',9,square=True)
    for s in (-1,1):
        n=unit(v(s*.90,0,.44))
        center=v(s*.396,1.82,.23)
        side=unit(v(-s*.44,0,.9))
        for size,push,col in [(.165,0,'4a2233'),(.151,.016,'fff6d3'),(.088,.038,'241836')]:
            m.oval(center+n*push+side*(.042 if size<.1 else 0),(size*.84,.035,size),col,10,n,side)
        m.oval(center+n*.076+Y*.036,(.028,.014,.028),'fff9dc',8,n,side)
        m.oval(center+v(s*.098,-.169,-.097),(.085,.023,.071),'ff725f',8,n,side)
        m.path([center-side*.155+Y*.18,center+side*.14+Y*.074+n*.073],[.037,.044],'8a3025',5,Y)
    m.path([(0,1.73,.44),(0,1.72,.57),(0,1.67,.80)],[.151,(.149,.086),.014],'f07918',6)
    m.path([(0,1.62,.45),(0,1.557,.64)],[.113,.014],'c0421d',6)
    for i in range(3):
        pt=v(0,2.14,.26-.238*i)
        m.path([pt-Y*.088,pt+v(0,.15,-.06),pt+v(0,.26+.078*(i==1),-.135),pt+v(0,.287+.072*(i==1),-.2)],
               [(.084,.117),(.092,.162),(.075,.12),(.029,.043)],['b41631','ed2736','fb4138'],8)
    m.part('Kerchief',(0,1.39,0),'Coat')
    m.path([(0,1.25,0),(0,1.34,0),(0,1.43,0),(0,1.52,0)],[.49,.59,.551,.564],
           ['8b112a','ec2336','bc1433'],10)
    m.oval((.27,1.41,-.395),(.154,.123,.126),'d61e33',7)
    for k in range(2):
        last='Kerchief'
        for i in range(7):
            a=v(.27,1.4,-.4)+v(.139,.01,-.154)*i*(1-.18*k)
            b=a+v(.139,.01,-.154)*(1-.18*k)
            a[1]+=(.10-.21*k)*min(i*.56,1)
            b[1]+=(.10-.21*k)*min((i+1)*.56,1)
            name='Silk%d_%d'%(k,i)
            m.part(name,a,last)
            u=Y*(.097-.033*k)
            mid=unit(v(-1,0,-1))*.034
            seam = v(.023,.0,-.023)
            a -= seam
            b += seam
            if i == 6:
                mid += v(-.06,0,.06)
            m.quad(a+u,a+mid,b+mid,b+u,'e62035',-Z)
            m.quad(a+mid,a-u,b-u,b+mid,'b40d32',-Z)
            last=name
    # The rolled green paper horn carries the glow of a travelling star.
    m.part('Horn',(-.56,1.15,.14),'Coat')
    start=v(-.525,1.10,-.39)
    along=unit(v(.075,.315,1))
    m.path([start+along*t for t in [0,.084,.175,.88,1.12,1.44,1.53]],
           [.174,.206,.15,.18,.24,.241,.281],
           ['304248','d88629','385a51','748049','626e3d','f8b839'],8,X,False)
    m.path([start+along*t for t in [1.46,1.54]],[.189,.209],'1b2f32',8,X)
    for t in [.18,.68,.94]:
        m.path([start+along*t,start+along*(t+.051)],[.192,.194],'d9912c',8,X)
    m.part('Star',start,'Horn',True)
    m.oval(start-Z*.018,(.127,.125,.06),'ffc54c',8)
    m.save('hero')

if __name__ == '__main__':
    phoenix()
    hero()

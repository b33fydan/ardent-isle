"""Articulated 16-GAMI griffin and Crystal Quill. Run python studio/griffin_model.py."""
import math
import numpy as np
from model_io import save_model
from paper import Paper, vec as v, unit, X, Y, Z

m = Paper()
sides = [(1, "L"), (-1, "R")]
jet, coal, slate, ash = "171421", "292535", "393746", "53505a"
sand, bone, milk, shade = "d3ac7f", "ffe1ae", "fff1d3", "977151"
red, flame, wine = "e51826", "ff3732", "95142a"
gold, honey = "ffa119", "ffe190"


def feather(a, b, w, c, n=-Z, bend=0, tip=None):
    """Folded keel, stepped vane cuts and a split, contrasting flight tip."""
    d = b-a
    side = unit(np.cross(n, d))
    face = unit(np.cross(d, side))
    def point(t, x, h=0):
        return a+d*t+w*(side*(x+bend*4*t*(1-t)) + face*h)

    for sign in (-1, 1):
        cuts = [(0,.12),(.24,.44),(.48,.5),(.59,.49),(.66,.47),(.725,.435),
                (.79,.38),(.84,.32),(.89,.255),(.93,.19),(.965,.115),(1,0)]
        for i, ((u,x), (t,y)) in enumerate(zip(cuts, cuts[1:])):
            ink = (tip if tip and u >= (.48 if sign>0 else .59) else c)
            f = 1 if sign>0 else .78
            p = point(u,0,.17*(1-u*u))
            q = point(t,0,.17*(1-t*t))
            l, r = point(u,x*sign), point(t,y*sign)
            if i < 3:
                m.quad(p,l,r,q,ink,face,f)
                edge = [l,r]
            else:
                # One deep paper nick and square steps toward the point.
                notch = point(t-.115,.23*sign) if i == 4 else point(t,x*sign)
                m.tri(p,l,notch,ink,face,f)
                m.tri(p,notch,q,ink,face,f)
                m.tri(q,notch,r,ink,face,f)
                edge = [l,notch,r]
            for left, right in zip(edge, edge[1:]):
                m.quad(left,right,right-face*.008,left-face*.008,ink,side*sign,.54)


def spike(a, b, r, color=bone):
    m.path([a, a*.57+b*.43+Y*r*.35, b], [r,r*.68,.002], color, 5)


def body():
    m.part('Pelvis',(0,.95,0))
    m.oval(v(0,.965,0),(.26,.18,.2),coal)
    m.path([(0,1,0),(0,1.065,0),(0,1.09,0)],[(.27,.206),(.255,.20),(.25,.2)],
           [shade,sand],10)
    for s,_ in sides:
        for j in range(4):
            a = j*1.0
            x = v(s*math.sin(a),0,math.cos(a))
            m.plume(x*.18+Y*1.10,x*.36+Y*(.776+.04*(j%2)),.205,
                    [bone,coal,red,slate][j],x,s*.12)
            m.plume(x*.19+Y*1.11,x*.35+Y*.89,.181,bone,x)
    m.part('Chest',(0,1.065,0),'Pelvis')
    m.path([(0,1.02,0),(0,1.25,0),(0,1.48,0),(0,1.58,0),(0,1.79,.045)],
           [(.2,.157),(.264,.19),(.375,.226),(.363,.208),(.164,.147)],coal,10)
    for s,_ in sides:
        for j in range(4):
            x = (.095+.054*j)*s
            m.plume(v(x,1.51,.216-.014*j),v(x*1.11,1.08+.062*j,.221-.02*j),
                    .123,[sand,bone,shade,slate][j],Z)
        for j in range(3):
            m.plume(v(s*.045,1.26+j*.1,-.185),v(s*.27,1.04+j*.11,-.17),
                    .179,slate,-Z,s*.09)
    # Breastplate, brow ridges, recessed eye sockets and hanging teeth.
    m.path([(0,1.207,.24),(0,1.354,.241),(0,1.52,.219),(0,1.613,.185)],
           [(.091,.069),(.257,.086),(.296,.119),(.155,.081)],[sand,bone,milk],8)
    for s,_ in sides:
        eye = v(.148*s,1.415,.315)
        rim = [eye+v(s*x,y,-.32*x) for x,y in
               [(-.095,.04),(.08,.084),(.069,-.024),(-.018,-.061),(-.078,-.036)]]
        m.plate(rim,eye,jet,Z)
        m.plume(v(.031*s,1.45,.351),v(.376*s,1.667,.09),.122,milk,Z,-s*.18)
        m.plume(v(.055*s,1.372,.332),v(.321*s,1.437,.142),.088,bone,Z)
        spike(v(.112*s,1.342,.268),v(.09*s,1.113,.285),.051)
        spike(v(.235*s,1.398,.192),v(.204*s,1.225,.234),.056)
        m.oval(v(s*.036,1.317,.327),(.021,.04,.016),jet,5)
        for j in range(4):
            m.plume(v(.13*s,1.737,.08-.065*j),v((.32+.03*j)*s,1.485+.041*j,.197-.13*j),
                    .194,[jet,slate,coal,ash][j],s*X)
    spike(v(0,1.525,.304),v(0,1.21,.36),.079,milk)
    # Back mantle, visible through the gap between folded wings.
    for j in range(-3,4):
        feather(v(j*.022,1.765,-.11),v(j*.10,1.263+.08*abs(j),-.3),
                .185,coal if j%2 else slate,-Z,j*.04,red if abs(j)==2 else None)


def head():
    m.part('Head',(0,1.724,.03),'Chest')
    m.oval(v(0,1.946,.079),(.25,.251,.29),jet,12)
    for s,_ in sides:
        normal=unit(v(s,.12,.36))
        # Raven cheek fans, tipped crest, and the broad sweep behind the head.
        for j in range(6):
            feather(v(s*.165,1.971,.194-j*.052),
                    v(s*(.257+.027*j),1.675+.078*j,-.086-.069*j),
                    .163,[slate,coal,jet,slate,coal,jet][j],normal,s*.12,red if j==2 else None)
        for j in range(4):
            feather(v(s*.072,2.002,.052),v(s*(.386-.043*j),2.054+.071*j,-.356-.04*j),
                    .16,[coal,slate,jet,red][j],unit(v(s,.7,0)),s*.04,flame if j in [0,3] else None)
        for j in range(4):
            feather(v(s*(.042+.045*j),2.081,-.064),
                    v(s*(.024+.109*j),1.69+.09*j,-.321-.03*j),.167,
                    [jet,slate,coal,slate][j],-Z,s*.13,red if j==3 else None)
        # Fierce amber eye set into a black mask under the overhanging skull.
        front=unit(v(.77*s,0,1))
        lat=unit(v(s,0,-.77))
        eye=v(.158*s,1.996,.302)
        for rad,z,c in [(.073,0,jet),(.053,.007,'bf4a09'),(.045,.012,gold),(.016,.016,jet)]:
            m.oval(eye+front*z,(rad,.012,rad*.68),c,10,front,lat)
        m.oval(eye+front*.028+Y*.006+lat*.008,(.009,.005,.009),milk,6,front,lat)
        for c,up,out in [(jet,0,.037),(bone,.023,.046)]:
            brow=eye+front*out+Y*up
            rim=[brow+lat*x+Y*y for x,y in [(-.128,-.025),(.169,.052),(.103,.106),(-.082,.051)]]
            m.plate(rim,brow+Y*.048+front*.02,c,front)
        m.plume(v(.085*s,1.961,.369),v(.283*s,1.935,.126),.043,slate,front)
        m.plume(v(.032*s,2.025,.406),v(.346*s,2.174,.067),.103,bone,front,s*.09,.24)
        m.plume(v(.062*s,1.887,.378),v(.286*s,1.924,.079),.038,gold,front)
        m.plume(v(.177*s,1.923,.262),v(.337*s,1.885,.003),.103,bone,normal)
    # Hooked two-tone bill and gold cere.
    m.path([(0,1.895,.267),(0,1.847,.462),(0,1.834,.544)],
           [(.124,.063),(.085,.04),.012],[gold,shade],8)
    m.path([(0,1.951,.295),(0,1.956,.413),(0,1.921,.533),(0,1.839,.609),
            (0,1.761,.614),(0,1.705,.583)],
           [(.145,.089),(.119,.082),(.084,.076),(.057,.042),(.027,.026),.004],
           [gold,'e0bd91','beaa94','a58e81','796863'],8)
    for s,_ in sides:
        m.oval(v(.095*s,1.985,.411),(.02,.013,.023),jet,6)
    # Long black nape feathers cover the rear seam of the helmet.
    for j in range(-3,4):
        feather(v(j*.031,2.187,-.202),v(j*.101,1.751+.054*abs(j),-.437),
                .172,[jet,slate,coal,jet][abs(j)],-Z,j*.053,red if abs(j)==2 else None)
    # Angular ivory skull helm with scarlet inlay and swept horns.
    m.path([(0,2.033,.06),(0,2.111,.069),(0,2.19,.019),(0,2.22,-.04)],
           [(.285,.29),(.291,.289),(.205,.209),(.104,.112)],[sand,bone,milk],10)
    for s,_ in sides:
        n=unit(v(s,.2,.65))
        m.oval(v(.226*s,2.111,.215),(.095,.019,.054),jet,6,n,unit(v(.65*s,0,-1)))
        m.plume(v(.014*s,2.039,.395),v(.298*s,2.176,.132),.073,milk,n)
        m.plume(v(.195*s,2.178,.133),v(.35*s,1.955,.082),.083,bone,n)
        spike(v(.213*s,2.138,.056),v(.391*s,2.471,-.275),.093,milk)
        spike(v(.093*s,2.161,.18),v(.157*s,2.389,.059),.049)
        feather(v(s*.111,2.151,.034),v(.318*s,2.324,-.44),.131,red,Y,s*.13,flame)
        m.plume(v(.019*s,2.059,.398),v(.231*s,2.234,-.189),.072,red,Y)
    spike(v(0,2.151,.286),v(0,1.963,.455),.082,milk)
    spike(v(0,2.204,.111),v(0,2.352,-.039),.052,bone)
    feather(v(0,2.164,.019),v(0,2.432,-.49),.176,red,Y,0,flame)


def wings():
    for s,tag in sides:
        joint=v(s*.556,1.888,-.366)
        root=v(s*.148,1.525,-.184)
        m.part("Wing"+tag,root,"Chest")
        m.path([root,root*.54+joint*.46-Y*.086,joint],[.123,.112,.09],coal,7)
        for j in range(7):
            u=j/6
            a=root*(1-u)+joint*u
            b=v(s*(.18+.55*u),1.04-.3*u,-.475-.152*u)
            feather(a,b,.172,[slate,coal,jet][j%3],-Z,s*.1,wine if j==2 else None)
            feather(a-Z*.05,b*.62+a*.38-Z*.087,.175,[coal,slate,ash][j%3],-Z,s*.1)
        m.part("Fan"+tag,joint,"Wing"+tag)
        # Primaries sweep down and away from the elbow. Stagger each row in depth.
        for j in range(10):
            u=j/9
            a=joint+v(s*(u-.5)*.183,-.16-.115*u,-.025*u)
            b=v(s*(.331+.807*u),.365+.633*abs(1.42*u-1)**1.45+.087*(j%2),-.76+.201*u)
            feather(a,b,.17+.05*u,[jet,coal,slate][j%3],-Z,s*.085,
                    [wine,red,flame,red,jet,flame,red,wine,flame,red][j])
            feather(a-Z*.062,b*.708+a*.292-Z*.101,.193,
                    [coal,slate,jet][j%3],-Z,s*.11,red if j in [2,5,6,8] else None)
        for layer in range(3):
            for j in range(7-layer):
                u=(j+.29*(layer%2))/(6-layer)
                a=joint+v(s*(u-.5)*.12,-.094+.04*layer,-.088-.026*layer)
                b=joint+v(s*(-.185+.74*u-.083*layer),-.887+.201*layer+.13*u,
                          -.334-.023*layer+.135*u)
                feather(a,b,.18,[slate,coal,ash,slate,jet][(j+layer)%5],-Z,s*.13)
        m.oval(joint,(.117,.107,.134),sand,7)
        for j in range(5):
            a=joint+v(s*.015,.087,-.035)
            b=joint+v(s*(-.213+.145*j),-.294+.043*j,-.245+.072*j)
            m.plume(a,b,.138,[bone,milk,bone,sand,bone][j],Y*.65-Z,s*.12,.21)
        # The front face gets a separate overlapping row over the shoulder seam.
        for j in range(6):
            a=joint+v(0,.012,.08)
            b=joint+v(s*(-.105+.13*j),-.796+.05*j,-.059)
            feather(a,b,.201,[coal,slate,jet][j%3],Z,-s*.11,red if j==4 else None)

    m.part("Tail",(0,.96,-.154),"Pelvis")
    tip=v(.181,.539,-.871)
    m.path([(0,.956,-.143),(.028,.77,-.53),(.107,.587,-.729),tip],
           [.092,.082,.064,.061],[coal,slate,sand],7)
    m.part("Tuft",tip,"Tail")
    for j in range(7):
        angle=-.39+j*.238
        b=tip+v((.48+.081*(j%2))*math.cos(angle),.53*math.sin(angle),-.138-.06*math.sin(angle))
        feather(tip,b,.195,bone if j%2 else milk,-Z,-.245,red if j>=4 else None)


def limbs():
    for s,tag in sides:
        hip=v(s*.139,.95,0)
        knee=hip-Y*.458
        ankle=knee-Y*.456
        m.part("Thigh"+tag,hip,"Pelvis")
        m.path([hip,hip-Y*.144,knee+Y*.106,knee],[.138,.155,.101,.086],
               [coal,shade,sand],8)
        for j in range(7):
            u=j*math.tau/7
            n=v(s*math.sin(u),0,math.cos(u))
            m.plume(hip+n*.10,hip+n*.19-Y*(.312+.056*(j%2)),.208,
                    [milk,bone,slate,red,coal,sand,bone][j],n,s*.16)
        m.part("Shin"+tag,knee,"Thigh"+tag)
        m.oval(knee,(.107,.11,.117),sand,8)
        m.plume(knee+v(0,.116,.097),knee+v(0,-.142,.133),.227,milk,Z,0,.28)
        m.path([knee,knee-Y*.21,ankle],[.094,.084,.071],sand,7)
        for j in range(5):
            a=knee-Y*(.047+j*.081)
            r=.122-.008*j
            m.path([a,a-Y*.074,a-Y*.086],[r*.75,r,r*.96],[bone,sand],7)
        m.part("Foot"+tag,ankle,"Shin"+tag)
        m.oval(ankle,(.102,.09,.133),bone,8)
        for j in (-1,0,1):
            a=ankle+v(j*.034,0,.019)
            b=ankle+v(.087*j,-.035,.172-.03*abs(j))
            m.path([a,(a+b)*.5+Y*.017,b],[.056,.059,.054],[bone,milk],6)
            m.path([b,b+v(.016*j,-.008,.059),b+v(.027*j,-.065,.098)],
                   [.052,.039,.003],[coal,jet],6)
        m.path([ankle,ankle+v(0,-.031,-.114),ankle+v(0,-.098,-.161)],
               [.042,.041,.003],[sand,jet],6)
        shoulder=v(s*.342,1.542,.01)
        elbow=shoulder-Y*.347
        palm=elbow-Y*.376
        m.part("Arm"+tag,shoulder,"Chest")
        m.path([shoulder,shoulder-Y*.137,elbow],[.123,.109,.076],[slate,coal],8)
        m.oval(shoulder,(.143,.12,.152),sand,8)
        for j in range(6):
            a=shoulder+v(-s*.087,.076,.01)
            b=shoulder+v(s*(.169+.06*math.sin(j*.6)),-.087-.034*(j%2),.215-.082*j)
            m.plume(a,b,.144,[milk,bone,red,bone,milk,sand][j],Y+X*s,s*.13,.23)
        m.oval(elbow,(.079,.089,.087),jet,7)
        m.part("Wrist"+tag,elbow,"Arm"+tag)
        m.path([elbow-Y*i for i in (0,.07,.185,.246,.284,.3,.362)],
               [.083,.101,.086,.079,.086,.084,.061],[sand,bone,sand,bone,gold,coal],8)
        for j in range(4):
            a=elbow+v(s*.063,-.026-j*.044,-.015)
            b=elbow+v(s*.135,.067-.103*j,-.091)
            m.plume(a-Y*.11,b,.17,[milk,bone,red,bone][j],X*s)
        m.oval(palm,(.077,.098,.083),shade,7)
        for j in range(-1,2):
            a=palm+v(.044*s,-.024,j*.054)
            b=a+v(.005*s,-.093,.011*j)
            c=b+v(-s*.065,-.099,.011*j) if s>0 else b+v(-s*.101,.016,0)
            m.path([a,b,(b+c)*.5-X*s*.015,c],[.034,.032,.021,.004],[bone,coal,jet],6)
        m.path([palm+Z*.056,palm+Z*.103-X*s*.061,palm+Z*.058-X*s*.111-Y*.087],
               [.036,.033,.004],[bone,jet],6)
        if tag=="R":
            quill(palm)


def quill(palm):
    # The hand carries an independent pivot. The blade follows local +Y.
    m.part("CrystalQuill",palm,"WristR")
    m.path([palm+Y*i for i in (-.256,-.21,-.17,.127,.149,.174,.197)],
           [.006,.044,.031,.028,.086,.096,.054],[honey,gold,bone,gold,honey,gold],8)
    def spine(t):
        return palm+Y*(.19+t*1.39)+X*(.383*t**2-.21*t)
    m.path([spine(i/18) for i in range(19)],[.029-.027*i/18 for i in range(19)],milk,6)
    m.part("Vane",palm,"CrystalQuill")
    for s,_ in sides:
        # Each barb has a raised longitudinal fold. Vertex color encodes distance
        # from the shaft, a facet brightness and longitudinal position.
        steps = 13
        for j in range(steps):
            def row(f, x, depth):
                u = (j+f)/steps
                if f == 1 and j in (2,5,7,9):
                    u -= .055*x**3
                # Shared edges on neighbouring vanes, except for the cutouts.
                t = u + (.16+.09*math.sin(u*math.pi))*(1-u)*x
                w = (.209+.037*s)*math.sin(math.pi*u)**.83
                return spine(t)+X*(s*w*x)+Z*(depth*(1-x))
            for f,g,h,k,light in [(0,.45,0,.018,.52),(.45,1,.018,0,1)]:
                a,b = row(f,0,h),row(g,0,k)
                last = 0
                for x in [.72,1.]:
                    c,d = row(f,x,h),row(g,x,k)
                    start=len(m.faces)
                    m.quad(a,b,d,c,v(last,light,j/steps))
                    for vertex in m.faces[start:]:
                        if np.allclose(vertex[:3],c) or np.allclose(vertex[:3],d):
                            vertex[6]=x
                    a,b,last=c,d,x


if __name__ == "__main__":
    body()
    head()
    limbs()
    wings()
    save_model(m, "griffin_model")

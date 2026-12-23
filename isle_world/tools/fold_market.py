"""Build the lantern market, folded bird rigs and moth. Run with Python and NumPy.
Only the new props are written. Their .glb.import files bind the island's paper shaders.
"""
import math
import random

from fold import Fold, vec as v, X, Y, Z, mix
import props

WOOD = '84402e'
BARK = '502836'
HONEY = 'e99742'
IVORY = 'fff0bd'
INK = '251933'


def lamp(m, pos, size, parent='Root', name='Flame'):
    with m.at(pos, scale=size):
        holder = m.current
        for s in [-1, 1]:
            m.path([Y*.17*s, Y*.22*s], [.155, .12], '733431', 8)
        for s in [-1, 1]:
            m.path([v(.15*s, -.18, 0), v(.195*s, 0, 0), v(.15*s, .18, 0)],
                   [.014]*3, HONEY, 5)
        m.path([-Y*.20, -Y*.37], [.012, .04], 'e34625', 5)
        m.part(name, (0, 0, 0), parent, glow=True)
        m.path([Y*h for h in (-.18, -.08, .08, .18)], [.13, .196, .196, .13],
               ['ff8731', 'ffbe55', 'ff9037'], 8)
        m.into(holder)


def folk(kind, coat, cap, scarf, fluff):
    """Feet and sleeves swing independently. The head turns about the collar."""
    m = Fold()
    red = 'fa592c'
    dark = mix(coat, INK, .37)
    farmer = kind == 'grower'
    owl = kind == 'keeper'
    m.part('Coat', (0, .48, 0))
    m.path([Y*y for y in (.31, .37, .61, .84, .92)],
           [(.36,.29), (.38,.30), (.32,.26), (.31,.21), (.17,.16)],
           [dark, coat, coat, dark], 10)
    m.path([Y*.49, Y*.55], [(.36,.292), (.355,.282)], BARK, 10)
    m.box((0,.524,.287), (.104,.079,.039), HONEY)
    for y in (.63,.716):
        m.oval((0,y,.255), (.032,.032,.024), 'ffbf64', 6)
    for s in (-1,1):
        m.plume((0,.66,-.12), (.13*s,.26,-.55), .2, dark, Y, split=False)
    m.path([Y*.78, Y*.868, Y*.93], [(.35,.29), (.39,.31), (.29,.245)], [scarf, mix(scarf,IVORY,.22)], 9)
    m.plume((-.19,.9,.21), (-.27,.55,.22), .18, scarf, split=False)
    m.plume((-.18,.88,.26), (-.09,.68,.288), .14, scarf, split=False)
    m.part('Face', (0,.91,0), 'Coat')
    m.oval((0,1.195,0), (.434,.354,.368), fluff, 10)
    for s in (-1, 1):
        # Small pointed cheek plumes, ivory eye discs, jet pupils and catchlights.
        m.plume((.26*s,1.16,.12),(.488*s,1.03,.03),.186,fluff, split=False)
        m.oval((.156*s,1.18,.286), (.187,.188,.082), 'fff2d0', 9)
        m.oval((.15*s,1.185,.365), (.076,.093,.045), INK, 9)
        m.oval((.15*s-.014,1.217,.407), (.024,.023,.012), 'ffffff', 7)
        m.oval((.258*s,1.086,.353), (.049,.02,.015), 'ea8651', 6)
        if owl:
            m.plume((s*.102,1.31,.369), (s*.455,1.53,.10), .141, fluff, split=False)
            m.plume((s*.24,1.39,0), (s*.365,1.72,-.086), .23, fluff, split=False)
        else:
            m.plume((s*.10,1.28,.368), (s*.251,1.32,.314), .043, BARK, split=False)
    m.path([(0,1.105,.329),(0,1.10,.434),(0,1.069,.544)],
           [(.103,.07),(.076,.068),(.008,.01)], ['ffad36','f3812c'], 5)
    if not owl:
        # Stitched straw sunhat or upturned boat hat.
        brim = .61 if farmer else .48
        m.path([Y*y for y in (1.375, 1.419, 1.505, 1.59, 1.674)],
               [brim,brim,.38,.32,.22 if farmer else .08], [BARK,cap,scarf,cap], 10)
        m.plume((.227,1.49,.244),(.52,1.868,.078),.189, red if farmer else scarf, split=False)
        m.plume((.245,1.54,.233),(.371,1.81,.08),.133, IVORY, split=False)
    else:
        m.plume((0,1.4,.1),(.047,1.623,-.08),.179,cap,split=False)
    for s,side in [(-1,'R'),(1,'L')]:
        m.part('Foot'+side, (.153*s,.34,0))
        m.path([(.153*s,.078,0),(.153*s,.42,0)], [.061,.092], INK, 6)
        m.oval((.153*s,.109,.027), (.121,.11,.175), '412638', 7, square=True)
        m.oval((.153*s,.06,.153), (.117,.059,.124), HONEY, 7)
        m.part('Sleeve'+side, (.3*s,.756,0), 'Coat')
        m.path([(.264*s,.79,0),(.38*s,.69,.066),(.443*s,.53,.171)],
               [.099,.143,.093], [coat,dark], 7)
        m.oval((.45*s,.548,.203), (.093,.082,.106), fluff, 7)
        for j in (0,1):
            m.plume((s*.347,.74,.105),(s*(.49+.057*j),.443+.078*j,.144),.123,
                    mix(coat,IVORY,.23*j), split=False)
    if kind=='courier':
        m.part('Pack',(0,.65,-.24),'Coat')
        m.box((0,.69,-.376),(.47,.406,.273),'b65628',edge=BARK)
        m.box((0,.787,-.52),(.481,.203,.03),HONEY)
        m.box((0,.733,-.546),(.088,.09,.016),IVORY)
        m.path([(-.306,.947,-.381),(.306,.947,-.381)],[.085]*2,IVORY,8)
    if owl:
        m.into('SleeveR')
        m.path([(-.456,.56,.211),(-.531,.52,.407),(-.592,.42,.452)], [.02]*3, HONEY, 6)
        lamp(m,(-.592,.334,.452),.71,'SleeveR')
    print(kind, m.save(kind))


def moth():
    m=Fold()
    m.path([(0,.132,0),(0,.01,0),(0,-.155,0)],[.027,.052,.009],INK,5)
    for s,side in [(-1,'R'),(1,'L')]:
        m.path([(0,.105,0),(.083*s,.213,0)], [.01,.004],HONEY,4)
        m.part('Fold'+side,(0,0,0),glow=True)
        def p(x,y,z=0):
            return v(x*s,y,z)
        for rim,peak,tones in [
                ([p(.012,.022),p(.419,.248),p(.32,.014),p(.127,-.064)],p(.21,.04,.09),
                 ['ff7921','ffda61','fb4e1e','ff9536']),
                ([p(.02,.015),p(.216,-.013),p(.117,-.225),p(.024,-.135)],p(.1,-.092,.038),
                 ['ff9947','ffbe43','da3126','ff602b'])]:
            for i,b in enumerate(rim):
                m.tri(rim[i-1],b,peak,tones[i],Z)
        m.into('Root')
    print('moth', m.save('fold_moth'))


def stall(name, tone, stock):
    """A striped, tent-fold roof over a slatted fruit counter."""
    m = Fold()
    rng = random.Random(118)
    m.box((0,.39,.31),(3.25,.74,.89),WOOD,edge=BARK)
    for i in range(13):
        m.box(((i-6)*.247,.391,.771),(.222,.72,.053),mix(WOOD,HONEY,rng.uniform(.18,.55)))
    for y in (.09,.72):
        m.box((0,y,.81),(3.4,.087,.092),BARK)
    m.box((0,.813,.346),(3.482,.11,1.105),HONEY, edge=WOOD)
    for s in (-1,1):
        m.box((1.514*s,1.386,.22),(.116,2.772,.131),WOOD)
        m.box((1.514*s,2.572,.18),(.122,.115,2.13),WOOD)
        m.path([(1.51*s,2.084,.24),(1.51*s,2.58,1.09)],[.054,.054],HONEY,5)
        m.path([(1.48*s,2.60,.953),(1.48*s,2.263,.953)],[.016]*2,INK,4)
        lamp(m,(1.48*s,2.04,.953),1.07,name='Lamp'+str(s+2))
    # Striped canvas, scalloped hems, piping, little creases at the peaks.
    for i in range(9):
        x = (i-4)*.445
        col = tone if i%2==0 else IVORY
        for side in (1,-1):
            a, b = v(x-.223,2.615,.19+1.115*side),v(x+.223,2.615,.19+1.115*side)
            apex = v(x,3.361,.19)
            m.tri(a,b,apex,col,Y,.83)
            m.tri(a,apex,apex-X*.223,col,Y,1.08)
            m.tri(b,apex,apex+X*.223,col,Y)
            c = (a+b)*.5 - Y*.302
            m.quad(a,b,b-Y*.171,a-Y*.171,col,Z*side)
            m.tri(a-Y*.171,b-Y*.171,c,col,Z*side)
    for j in range(3):
        xx = (j-1)*1.027
        with m.at((xx,.865,.357)):
            m.box((0,.126,.421),(.972,.216,.061),WOOD)
            m.box((0,.206,.422),(.973,.038,.068),HONEY)
            for s in (-1,1):
                m.box((s*.464,.112,0),(.043,.193,.88),BARK)
            for n in range(8):
                cc = stock if j!=1 else 'ed5130'
                x,z = (n%3-1)*.284, (n//3-1)*.29
                m.oval((x,.224,z), (.161,.165,.149),mix(cc,IVORY,rng.random()*.17), 6)
                m.plume((x,.368,z),(x+.13,.428,z+.045),.091,'75b150',Y,split=False)
    m.box((0,.448,.855),(.885,.659,.04),tone)
    for s in (-1,1):
        m.box((0,.448+s*.292,.881),(.89,.031,.027),IVORY)
    m.plume((-.18,.219,.91), (.16,.669,.91),.318,IVORY, split=False)
    print(name, m.save(name))


def festoon():
    m = Fold()
    pts = [v(0,3.855-.57*math.sin(math.pi*i/16),i*.5-4) for i in range(17)]
    for s in (-1,1):
        m.box((0,1.976,s*4),(.104,3.928,.112),BARK)
        m.path([(0,3.856,s*4),(0,4.217,s*4)],[.164,.012],HONEY,5)
    m.path(pts,[.02]*len(pts),WOOD,5)
    for j in range(2,16,3):
        p=pts[j]
        m.path([p,p-.184*Y],[.014]*2,WOOD,4)
        lamp(m,p-.3*Y,.741,name='Shade'+str(j))
    print('festoon',m.save('festoon'))


if __name__ == '__main__':
    folk('keeper', '337283','dc8b3e','ef5037','ad6643')
    folk('grower', 'd54b31','eebd50','359e98','ffe39a')
    folk('courier','266389','d43c26','ffae26','424162')
    stall('pear_stand','da4a29','e7ce47')
    stall('plum_stand','25989b','a377ee')
    festoon()
    moth()

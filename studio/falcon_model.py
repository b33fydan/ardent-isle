"""Generate the studio's articulated peregrine. Run python studio/falcon_model.py."""
from model_io import save_model
from paper import Paper, vec as v, unit, X, Y, Z

m = Paper()
ink, navy, blue, teal, jade = '18172e', '1b2846', '314f71', '126779', '299395'
cream, bone, amber, gold, copper = 'fff2c8', 'e2bf93', 'ffe586', 'f6ab38', 'c9602b'
scarlet, ruby, burgundy = 'fb3032', 'c41130', '831334'
# Looking down local +Z, the hero's left side is +X.
sides = [(1, 'L'), (-1, 'R')]


def diamond(center, width, height, color, normal):
    m.plate([center+X*width, center+Y*height, center-X*width, center-Y*height],
            center+normal*.019, color, normal, .004)


def body():
    m.part('Pelvis', (0, .95, 0))
    m.oval(v(0,.958,0), (.268,.192,.187), navy, 10)
    m.path([(0,1.012,0),(0,1.037,0),(0,1.104,0),(0,1.119,0)],
           [(.272,.201),(.286,.212),(.28,.208),(.258,.205)], [copper,'652a2a',gold], 10)
    diamond(v(0,1.065,.214), .091, .081, gold, Z)
    diamond(v(0,1.065,.236), .046, .04, ruby, Z)
    # Protect the outside of the thigh, with a split in the middle for a long stride.
    for s, _ in sides:
        m.oval(v(.25*s,1.056,.035),(.063,.09,.125),'7e3927',6,square=True)
        m.oval(v(.288*s,1.094,.034),(.041,.041,.13),'a44f29',6,square=True)
        m.oval(v(.321*s,1.054,.048),(.013,.025,.025),gold,6)
    m.part('Chest', (0,1.065,0),'Pelvis')
    m.path([(0,1.02,0),(0,1.27,.01),(0,1.49,.012),(0,1.57,0),(0,1.694,0)],
           [(.19,.154),(.267,.185),(.37,.24),(.362,.212),(.19,.166)], [navy,teal,teal,blue],10)
    # Stagger the ivory breast feathers down the centre of the cuirass.
    for s,_ in sides:
        for i in range(3):
            a = v(s*(.10+.085*i),1.607,.16-.019*i)
            b = v(s*(.04+.098*i),1.19+.076*i,.199-.026*i)
            m.plume(a,b,.2,[bone,'efd3a5',cream][i],Z,-s*.12,.23,False)
        for i in range(3):
            m.plume(v(s*(.09+i*.079),1.616,.196-.018*i),
                    v(s*(.04+i*.10),1.312+.064*i,.26-.03*i),
                    .164,cream,Z,-s*.08,.16,False)
        for j in range(3):
            m.plume(v(.025*s,1.34+j*.072,.24+.022*j),v(.111*s,1.28+j*.07,.244+.016*j),
                    .029,navy,Z,0,.08,False)
        m.plume(v(s*.32,1.553,.148),v(s*.172,1.128,.16),.108,blue,Z,-s*.15)
    # A sun pin at the seam of the folded mantle.
    for normal in (Z,-Z):
        at = v(0,1.529,.284 if normal[2]>0 else -.365)
        diamond(at,.101,.136,copper,normal)
        diamond(at+normal*.021,.076,.11,gold,normal)
        diamond(at+normal*.042,.044,.078,amber,normal)


def head():
    m.part('Head',(0,1.724,.03),'Chest')
    m.oval(v(0,1.962,.04),(.302,.313,.323), navy, 12)
    m.oval(v(0,1.87,.128),(.241,.201,.209),cream,10)
    for s,_ in sides:
        # Pale cheek fans, dark moustaches and swept crown.
        outward=unit(v(s,.06,.44))
        for i in range(5):
            m.plume(v(s*.215,1.948,.217-.04*i),
                    v(s*(.275+.021*i),1.726+.056*i,.015-.072*i),
                    .169, [bone,cream,cream,blue,navy][i], outward, -s*.13, .18)
        m.plume(v(s*.16,2.034,.293),v(s*.247,1.719,.196),
                .114,ink,outward,-s*.23,.21,False)
        for i in range(4):
            m.plume(v(s*.09,2.164,.17),v(s*(.252+.035*i),2.032+.069*i,-.306+.011*i),
                    .152,[navy,blue,teal,blue][i], unit(v(s,.55,.3)),s*.18)
        for i in range(3):
            m.plume(v(s*.075,2.168,-.124),v(s*(.063+i*.101),1.768+i*.081,-.307+.018*i),
                    .18,[teal,blue,navy][i],-Z,s*.1)
        # Eyes sit on a raked plane on either side of the bill.
        front=unit(v(.55*s,0,1))
        side=unit(v(s,0,-.55))
        eye=v(s*.147,1.986,.303)
        for scale, depth, col in [(1.18,0,ink),(1.04,.012,gold),(.9,.022,cream)]:
            rim=[eye+front*depth+scale*(side*x+Y*y) for x,y in
                 [(-.118,-.001),(-.057,-.068),(.019,-.086),(.092,-.047),(.128,.066),(.019,.043)]]
            m.plate(rim,eye+front*(depth+.014),col,front,.007)
        for rad,z,col in [(.063,.035,'853321'),(.046,.044,ink)]:
            m.oval(eye+front*z-Y*.016,(rad,.023,rad),col,10,front,side)
        m.oval(eye+front*.064+side*.017+Y*.006,(.014,.008,.014),cream,6,front,side)
        m.plume(v(s*.027,1.985,.369),v(s*.367,2.151,.113),.105,ink,front,s*.11,.24,False)
        m.plume(v(s*.033,2.04,.367),v(s*.391,2.222,.061),.109,teal,front,s*.06,.26,False)
    # A low windswept crest with a copper central score.
    for i in range(-2,3):
        m.plume(v(.061*i,2.083,.223-.024*abs(i)),
                v(.153*i,2.366-abs(i)*.057,-.416+.079*abs(i)),
                .184,[navy,blue,teal,blue,navy][i+2],Y,.046*i,.206)
    m.plume(v(0,2.009,.356),v(0,2.368,-.402),.064,gold,Y,0,.105,False)
    # The bill turns down sharply at the tip.
    m.path([(0,1.871,.297),(0,1.827,.407),(0,1.817,.468)],
           [(.117,.064),(.077,.046),.011],copper,8)
    m.path([(0,1.918,.302),(0,1.925,.385),(0,1.877,.505),(0,1.815,.544),(0,1.754,.52)],
           [(.135,.102),(.108,.091),(.063,.052),(.036,.036),.007],
           [gold,'ffbe3b','ea8227',ink],8)
    for s,_ in sides:
        m.oval(v(s*.081,1.955,.429),(.016,.015,.017),'712c1c',6)


def scarf():
    m.part('Scarf',(0,1.658,0),'Chest')
    m.path([(0,1.551,0),(0,1.618,0),(0,1.679,0),(0,1.724,0),(0,1.771,0)],
           [(.324,.271),(.352,.291),(.316,.277),(.334,.287),(.321,.282)],
           [burgundy,ruby,'dc1931',scarlet],10)
    knot=v(.248,1.69,-.218)
    m.oval(knot,(.111,.101,.096),ruby,8)
    # Two articulated ribbons emerge from the knot. Extend the edges across
    # the pivots so a bend never opens a hole on an outside corner.
    for k in range(2):
        last='Scarf'
        for j in range(6):
            name=f'Silk{k}_{j}'
            def run(i):
                return knot+v(.143*i, (.089-.159*k)*min(i*.48,1),-.09*i)*(1-k*.20)
            a,b=run(j),run(j+1)
            m.part(name,a,last)
            a-=v(.012,0,-.009)
            b+=v(.012,0,-.009)
            h=Y*(.072-.017*k)
            d=v(-.013,0,-.021)
            seam=b+d-(v(.103,0,-.064) if j==5 else 0)
            m.quad(a+h,a+d,seam,b+h,scarlet,-Z)
            m.quad(a+d,a-h,b-h,seam,ruby,-Z)
            m.quad(a+h,a+h*.85+d*.28,b+h*.85+d*.28,b+h,'ff8e39',-Z)
            last=name

def wings():
    for s, tag in sides:
        m.part('Wing'+tag,v(s*.182,1.547,-.154),'Chest')
        m.plume(v(.077*s,1.573,-.132),v(.51*s,.99,-.337),.44,navy,-Z,-s*.21)
        # Broad folded primaries beneath a band of shorter, bright coverts.
        # The coloured tips run in a chevron across the back.
        for j in range(8):
            u=j/7
            a=v(s*(.074+.348*u),1.41+.132*u,-.208-.054*u)
            b=v(s*(.226+.495*u),.581+.687*u**1.78,-.534+.19*u)
            m.plume(a,b,.159,[amber,gold,cream,copper][j%4],-Z,-s*.22)
            m.plume(a-Z*.018,.13*a+.87*b-Z*.036,.163,
                    [navy,blue,navy,teal][j%4],-Z,-s*.22)
            m.plume(.83*a+.17*b-Z*.042,.31*a+.69*b-Z*.056,.122,
                    [teal,navy,blue][j%3],-Z,-s*.25)
        for layer in range(3):
            for j in range(6):
                u=(j+.16*(layer%2))/5
                a=v(s*(.051+.294*u),1.487+.048*layer+.067*u,-.26-layer*.036)
                b=v(s*(.193+.443*u-.027*layer),.978+.152*layer+.446*u**1.36,
                    -.436-.022*layer+.087*u)
                colors=([blue,navy,blue],[teal,jade,teal],[bone,cream,amber])[layer]
                m.plume(a,b,.172,colors[j%3],-Z,-s*.166,.16)
        for i in range(5):
            u=i/4
            m.plume(v(.045*s,1.572,-.295),v(s*(.228+.338*u),1.371+.264*u,-.42+.039*u),
                    .151,[teal,blue,navy,teal,blue][i],-Z,-s*.123,.185)
        m.plume(v(s*.044,1.534,-.403),v(s*.528,1.632,-.403),.052,gold,-Z,0,.08,False)

    m.part('Tail',(0,.96,-.154),'Pelvis')
    for j in range(-3,4):
        a=v(.024*j,1.057,-.173)
        b=v(.084*j,.541+.025*abs(j),-.657+.04*abs(j))
        m.plume(a,b,.14,cream,-Z,-j*.035)
        m.plume(a-Z*.025,.17*a+.83*b-Z*.033,.152,[teal,blue,navy][abs(j)%3],-Z,-j*.033)


def limbs():
    for s, tag in sides:
        # Each segment is authored along -Y. The runtime bends the knee
        # analytically to meet the moving ankle target.
        hip=v(.139*s,.95,0)
        knee=hip-Y*.458
        ankle=knee-Y*.456
        m.part('Thigh'+tag,hip,'Pelvis')
        m.path([hip+Y*.023,hip-Y*.113,knee+Y*.103,knee],[.114,.136,.097,.083],navy,8)
        for i in range(3):
            m.plume(hip+v(s*.077,-.069,.057*i-.056),hip+v(s*.155,-.314+.039*i,.122*i-.133),
                    .116,[blue,teal,blue][i],X*s)
        m.part('Shin'+tag,knee,'Thigh'+tag)
        m.oval(knee,(.103,.104,.108),ink,8)
        m.oval(knee+Z*.054,(.091,.103,.072),blue,7)
        m.path([knee-Y*f for f in [0,.086,.106,.136,.273,.313,.336,.415,.46]],
               [.085,.11,.113,.116,.085,.087,.076,.064,.069],
               [blue,copper,amber,teal,blue,gold,'eb8229',gold],8)
        m.plume(knee+v(0,-.06,.109),knee+v(0,-.315,.067),.102,cream,Z,0,.156,False)
        m.part('Foot'+tag,ankle,'Shin'+tag)
        m.oval(ankle+v(0,-.012,.006),(.082,.077,.11),gold,7)
        for i in (-1,0,1):
            a=ankle+v(.037*i,-.022,.008)
            b=ankle+v(.068*i,-.031,.126)
            c=ankle+v(.102*i,-.054,.239-.047*abs(i))
            m.path([a,b,c],[.042,.043,.024],[gold,'e68628'],6)
            m.path([c,c+v(i*.012,-.009,.031),c+v(i*.019,-.046,.042)],[.025,.018,.003],ink,6)
        m.path([ankle,ankle+v(0,-.042,-.107),ankle+v(0,-.094,-.15)],[.037,.027,.004],[copper,ink],6)

        arm=v(s*.33,1.55,0)
        elbow=arm-Y*.347
        hand=elbow-Y*.312
        m.part('Arm'+tag,arm,'Chest')
        m.oval(arm-Y*.04,(.129,.15,.148),navy,9)
        m.path([arm,arm-Y*.134,elbow],[.112,.092,.079],blue,8)
        for i in range(4):
            m.plume(arm+v(s*.075,.072,-.047+.029*i),
                    arm+v(s*(.202-.017*i),-.163-.021*i,-.159+.102*i),
                    .131,[teal,jade,blue,teal][i],X*s,-.105*s)
        m.oval(elbow,(.09,.09,.088),navy,8)
        m.part('Wrist'+tag,elbow,'Arm'+tag)
        m.path([elbow-Y*f for f in [0,.046,.081,.201,.247,.28,.319]],
               [.086,.104,.109,.09,.08,.085,.063],
               [blue,gold,navy,teal,copper,'5c2832'],8)
        m.plume(elbow+v(.102*s,-.06,0),elbow+v(.099*s,-.235,0),.095,cream,X*s,0,.13,False)
        m.oval(hand-Y*.043,(.069,.105,.079),'442133',7)
        for i in range(-1,2):
            finger=hand+v(.024*s,-.073,.039*i)
            m.path([finger,finger+v(-s*.016,-.052,0),finger+v(-s*.061,-.069,0)],
                   [.024,.021,.007],[copper,amber],6)


if __name__=='__main__':
    body()
    head()
    scarf()
    wings()
    limbs()
    save_model(m, 'falcon_model')

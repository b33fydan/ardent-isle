"""Hand-cut pines and a slate overlook above a layered alpine valley."""
import random
import math
from paper import Paper, X, Y, Z, vec as v, TAU, ink
rng=random.Random(972)
uniform=rng.uniform

def tree(m,x,y,z,h,color):
    p=v(x,y,z)
    m.path([p,p+Y*h*.93],[.024*h,.009*h],'231732',5)
    for k in range(5):
        base=p+Y*h*(.21+k*.151)
        radius=h*(.214-k*.022)*uniform(.85,1.06)
        peak=base+Y*h*(.34-k*.029)
        points=[]
        for j in range(12):
            angle=j*TAU/12+k*.53
            radial=v(math.cos(angle),0,math.sin(angle))
            points.append(base+radial*radius*(1 if j%2 else .7)+Y*uniform(-.042,.012)*h)
        for j,a in enumerate(points):
            m.tri(points[j-1],a,peak,color,a-base,uniform(.75,1.19))
            m.tri(points[j-1],a,base,color,-Y,.6)

def landscape():
    m=Paper()
    for row in range(3):
        z=-32-row*15
        for i in range(12):
            x=(i-5.5)*11+uniform(-4,4)
            h=uniform(3,13.5)+row*2.9+min(6,abs(x)*.18)
            p=v(x,h,z+uniform(-5,5))
            col=['352354','563474','864778'][row]
            crown=['57406a','845090','c7739b'][row]
            for j in range(8):
                def slope(angle,t):
                    return p+v(math.cos(angle)*14,-(h+14),math.sin(angle)*12)*t
                a,b=j*TAU/8,(j+1)*TAU/8
                l,r=slope(a,.27),slope(b,.27)
                mid=slope((a+b)*.5,uniform(.08,.21))
                m.tri(p,l,mid,crown,(l-p)+Y*10)
                m.tri(p,mid,r,crown,(r-p)+Y*10)
                m.tri(l,r,mid,col,Z)
                m.quad(l,r,slope(b,1),slope(a,1),col,Z)
    for row in range(3):
        for i in range(45):
            x=(i-22)*1.52+uniform(-.78,.78)
            z=-17-row*5+uniform(-1,1)
            h=uniform(3,9)+row*1.5+abs(x)*.22
            tree(m,x,-7,z,h,['11102e','2a1a54','33235e'][row])
    for side in (-1,1):
        for i in range(16):
            x=side*uniform(21,28)
            z=uniform(-15,1.2)
            tree(m,x,-4.5,z,uniform(6,13),'100e26')
    # Complete the skyline behind the original valley. Leave a clear flight
    # corridor by the ridge, including along the two wing-tip arcs.
    old=rng.getstate()
    for i in range(32):
        angle=(i-5)*TAU/42
        radial=v(math.cos(angle),0,math.sin(angle))
        p=radial*uniform(35,50)+Y*uniform(7,19)
        for j in range(8):
            def slope(a):
                return v(13*math.cos(a),-p[1]-11,13*math.sin(a))
            a=j*TAU/8
            b=(j+1)*TAU/8
            l,r=p+slope(a)*.31,p+slope(b)*.31
            mid=p+slope((a+b)*.5)*uniform(.1,.22)
            m.tri(p,l,mid,'704581',-radial)
            m.tri(p,mid,r,'704581',-radial)
            m.tri(l,r,mid,'382759',-radial)
            m.quad(l,r,p+slope(b),p+slope(a),'382759',-radial)
    for row in range(2):
        for i in range(83):
            angle=TAU*(i-14+uniform(-.32,.32))/108
            radius=uniform(21,26)+row*6
            tree(m,math.cos(angle)*radius,-7,math.sin(angle)*radius,uniform(6,13)+row*2,
                 ['171035','302058'][row])
    rng.setstate(old)
    m.save('valley')
    m=Paper()
    m.path([(0,-3,.9),(0,-.48,.9),(0,-.055,.9)],[(9,7),(8.3,6.4),(7.7,6)],'302036',13)
    for j in range(11):
        for i in range(16):
            x=(i-7.5)*1.1+.55*(j%2)
            z=(j-4.27)*1.012
            if abs(x)>7.4 or z<-3.66 and abs(x)>4:
                continue
            r=uniform(.75,.9)
            col=rng.choice(['241e3b','2a2140','20193d','2e2544','271f43','382a4a'])
            y=uniform(-.04,.01)
            m.path([(x,-.65,z),(x,y-.085,z),(x,y,z)],[(r*.88,r*.88),(r,r*.91),(r*.94,r*.86)],
                   ['382433',col],6)
    for i in range(340):
        x=uniform(-7.8,7.8)
        z=uniform(-4.2,4.1)
        if abs(x)<4.6 and z> -2.35:
            continue
        p=v(x,0,z)
        h=uniform(.11,.61)
        for j in range(4):
            tip=p+v(uniform(-.65,.65),uniform(.43,1.1),uniform(-.45,.45))*h
            m.plume(p,tip,h*.24,rng.choice(['2c1830','5b2c43','2f233a','482541']),split=False)
    for i in range(230):
        x=uniform(-6.3,6.3)
        z=uniform(-3,4)
        p=v(x,.009,z)
        w=uniform(.027,.15)
        m.tri(p,p+Z*w+X*w*.4,p+X*w*1.7,rng.choice(['be7755','91524c','432234','cf8144']),Y)
    m.save('ridge')

if __name__=='__main__':
    landscape()

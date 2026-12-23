"""Rebuild the Quill Field paper models and original sounds with Python and NumPy."""
import math
import random
import wave
from pathlib import Path

import numpy as np
from fold import Fold, X, Y, Z, TAU, vec as v, mix

rng = random.Random(734)
rand = rng.uniform
audio = Path(__file__).resolve().parents[1] / 'audio'


def radial(a):
    return X * math.cos(a) + Z * math.sin(a)


def canopy(m, center, radius, tone, nr=8):
    # Fanned cardstock crown with a turned-under, sawtoothed edge.
    top = center + Y * radius * rand(.43,.68)
    foot = center - Y * radius * .43
    rim = [center + radius * (radial((i+.51)*TAU/nr)*rand(.76,1.14) + Y*rand(-.16,.10))
           for i in range(nr)]
    for i,b in enumerate(rim):
        a = rim[i-1]
        fold = (a+b)*.5 + Y*.16*radius
        ridge = (fold+top)*.5 + Y*.092*radius
        m.tri(a, b, fold, tone, Y, .90)
        m.tri(a, fold, ridge, tone, Y, .94)
        m.tri(b, fold, ridge, tone, Y, 1.03)
        m.tri(a, ridge, top, tone, Y, 1.05)
        m.tri(b, ridge, top, tone, Y, .99)
        m.tri(b, a, foot, tone, -Y, .76)
        if i%2 == 0:
            tip = (a+b)*.5-center
            for j in range(3):
                start = center + tip*.87
                end = center + tip*rand(1.06,1.28) + (b-a)*(.19*(j-1)) + Y*rand(-.46,.12)
                m.plume(start, end, radius*.112, mix(tone,'fff796',.19), tip, split=False)


def tree(name, colors):
    m = Fold()
    bark = '64433a'
    m.path([v(0,-.64,0), v(0,.34,0), v(.24,1.46,.08), v(-.1,2.8,0), v(.1,4.36,-.2), v(.03,5.3,0)],
           [.48,.35,.262,.20,.116,.03], bark, 8)
    for i in range(6):
        d = radial(i*TAU/6)
        m.path([d*.18+Y*.64,d*.40+Y*.16,d*.89-Y*.12],[.16,.20,.018],bark,5)
    for i in range(8):
        d = radial(i*2.4)
        h = 2.13+i*.265
        arm = Y*h
        end = d * rand(1.21,1.94) + arm + Y*1.24
        m.path([arm,arm+d*.95+Y*.54,end],[.157,.118,.044],bark,6)
        branch = end + d*.46 + Y*.14
        m.path([arm+d*.95+Y*.54,branch],[.064,.013],bark,5)
        tone = colors[i % len(colors)]
        m.sway = lambda p: min(1.,max(0.,p[1]-2.)*.145)
        canopy(m,end,rand(1.2,1.82),tone)
        canopy(m,branch - Y*.16,rand(.63,.88),tone,6)
        m.sway = 0.
    canopy(m,v(0,5.62,.1),2.27,colors[-1],10)
    print(name,m.save(name))


def fir():
    m = Fold()
    m.path([v(0,-.6,0),v(0,5.8,0)],[.28,.07],'5b4541',7)
    for j in range(5):
        h = 1.12 + j*1.19
        r = 2.06 - j*.26
        tint = ['176066','216d69','207e76','36896e','57a168'][j]
        m.sway = lambda p: p[1]*.04
        rim = [radial(i*TAU/14 + j*.35)*r*(1. if i%2 else .76)+Y*(h+(.4 if i%2==0 else 0)) for i in range(14)]
        for i,pt in enumerate(rim):
            m.tri(rim[i-1],pt,Y*(h+2.87),tint,pt-Y*h,.8 if i%2 else 1.1)
            m.tri(rim[i-1],pt,Y*(h+.17),tint,-Y,.53)
    print("cedar",m.save("cedar"))


def mountains():
    m = Fold()
    for i in range(55):
        a = TAU*i/55
        dist = rand(78,149)
        h = rand(13,39) + (18 if i%7==0 else 0)
        base = radial(a)*dist - Y*10
        width = rand(14,33)
        apex = base + Y*h + X*rand(-6,6)
        tone = rng.choice(['617e9c','496686','648896','53698f'])
        pts = [base + radial(t*TAU/9)*width*rand(.76,1.22) for t in range(9)]
        tips = [p + (apex-p)*rand(.60,.91) for p in pts]
        for k,p in enumerate(pts):
            d = p-base
            m.tri(p,pts[k-1],tips[k],tone,d,rand(.8,1.12))
            m.tri(tips[k-1],tips[k],pts[k-1],tone,d)
            m.tri(tips[k-1],tips[k],apex,'fff4df' if h>33 else tone,d)
    for i in range(18):
        a = TAU*i/18
        c = radial(a)*153 + Y*rand(24,56)
        for j in range(6):
            p = c + radial(a+math.pi/2)*(j-3)*6 + Y*rand(-2.6,2.6)
            m.oval(p,(rand(6,15),rand(1.1,6.2),rand(7,15)),'fff6e0',7)
    print("horizon",m.save("river_peaks"))


def sentry():
    m=Fold()
    wood, dark, hay, red, cream, jade = '9e552d','372133','f4ba55','d83e27','ffe2a0','196267'
    m.path([-Y*.15,Y*.06,Y*.19,Y*.24],[.56,.59,.49,.33],[dark,wood,dark],10)
    for i in range(4):
        with m.at(yaw=i*TAU/4):
            m.path([Y*.52,Y*.13+Z*.37,Z*.58],[.084,.13,.06],wood,5)
    m.path([Y*.16,Y*.72],[.135,.121],wood,8)
    m.part('Bale',(0,.38,0))
    m.path([Y*.42,Y*.61,Y*1.1,Y*1.33,Y*1.44],[.21,.32,.405,.342,.25],['ad672d','d39847','dca248',wood],10)
    m.path([Y*.52,Y*.633],[.298,.356],jade,11)
    m.path([-X*.86+Y*1.22,X*.86+Y*1.22],[.085,.089],wood,8,Z)
    for side in (-1,1):
        d = X*side
        for k in range(6):
            a = k*TAU/6
            start = d*.69+Y*1.22
            m.plume(start,start+d*rand(.23,.44)+(Y*math.cos(a)+Z*math.sin(a))*.17,.085,hay,Z,split=False)
        m.path([d*u+Y*1.22 for u in (.47,.52,.71,.79)],[.15,.18,.175,.14],[wood,jade,cream],8,Z)
        m.path([d*.79+Y*1.22,d*.855+Y*1.22],[.142,.13],red,8,Z)
    m.path([Y*1.32,Y*1.44,Y*1.52],[.39,.405,.285],['a12621',red],10)
    for i in range(2):
        m.plume((-.21,1.43,.1),(-.88-i*.18,1.11+i*.31,-.37),.15,red,Z,lift=.14)
    # An owl mask tied onto a straw bale, with a little paper crest.
    m.part('Mask',(0,1.41,0),'Bale')
    m.oval((0,1.705,.012),(.355,.327,.303),wood,9)
    for s in (-1,1):
        m.plume((s*.165,1.77,0),(s*.44,2.115,0),.235,jade,Z)
        m.oval((s*.131,1.725,.25),(.152,.139,.07),cream,8)
        m.oval((s*.127,1.714,.313),(.047,.079,.03),dark,7)
        m.path([v(s*.017,1.797,.327),v(s*.275,1.898,.183)],[.046,.075],jade,5,Y)
    m.path([v(0,1.738,.299),v(0,1.655,.437),v(0,1.593,.34)],[.074,.038,.009],hay,5)
    m.part('Bullseye',(0,1.012,.401),'Bale')
    for i,(radius,tone) in enumerate([(.426,dark),(.40,cream),(.323,red),(.235,cream),(.147,red),(.068,'ffba32')]):
        z=.37+i*.029
        m.path([v(0,1.012,z),v(0,1.012,z+.04)],[radius,radius*.98],tone,16)
    print('sentry',m.save('straw_sentry'))


def sounds():
    generator=np.random.default_rng(319)
    def noise(t,n):
        return np.convolve(generator.normal(size=t.size),np.hanning(n),mode='same')/math.sqrt(n)
    def write(name,s):
        with wave.open(str(audio/(name+'.wav')),'wb') as stream:
            stream.setparams((1,2,24000,0,'NONE',''))
            stream.writeframes((s*(25800/abs(s).max())).astype('<i2').tobytes())
    t=np.arange(12480)/24000
    for i in range(3):
        peak=[.119,.123,.155][i]
        env=np.exp(-((t-peak)/(.072+.012*i))**2)*np.minimum(1,t*44)
        voice=noise(t,15)+.51*noise(t,61)+.1*np.sin(TAU*t*(280+(-420 if i<2 else 1750)*t))
        ring=np.sin(TAU*(1580+i*366)*t)+.41*np.sin(TAU*3440*t)
        write('quill_swing'+str(i+1),env*voice+.046*ring*np.exp(-((t-peak-.08)/.119)**2))
    wood=(np.sin(TAU*t*(116+210*np.exp(-45*t)))+.54*np.sin(TAU*355*t)+.3*np.sin(TAU*511*t))
    write('bale_hit',(wood*np.exp(-17*t)+2*noise(t,8)*np.exp(-56*t)+.44*noise(t,29)*np.exp(-16*t))*np.minimum(1,t*620))
    t=np.arange(24000*6)/24000
    wind=noise(t,235)*.62+noise(t,38)*.125
    write('river_wind',wind*(.83+.17*np.cos(t*TAU/6))*np.minimum(1,np.minimum(t,6-t)*48))


if __name__=='__main__':
    tree('river_alder',['31896a','58aa59','73b850','9ec84d'])
    tree('flame_maple',['be4026','e85521','f58925','ffb632'])
    fir()
    sentry()
    mountains()
    sounds()

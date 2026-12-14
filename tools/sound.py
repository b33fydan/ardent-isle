"""Synthesize the ridge wind, feather foley, harmonic bed and encounter cues."""
import wave
from pathlib import Path
import numpy as np

OUT = Path(__file__).resolve().parents[1] / 'audio'
RATE = 32000
rng = np.random.default_rng(503)

def times(seconds):
    return np.arange(int(RATE*seconds))/RATE

def band(t, hz, spread):
    f=np.fft.rfftfreq(len(t),1/RATE)
    w=np.exp(-.5*((f-hz)/spread)**2)
    a=np.fft.irfft(np.fft.rfft(rng.normal(size=len(t)))*w,n=len(t))
    return a/a.std()

def write(name, a):
    samples=np.int16(np.tanh(a)*31500)
    with wave.open(str(OUT/(name+'.wav')),'wb') as out:
        out.setparams((1,2,RATE,0,'NONE','not compressed'))
        out.writeframes(samples.tobytes())

def tone(t,f):
    return np.sin(np.pi*2*f*t)

def chime(t,f):
    env=(1-np.exp(-90*t))*np.exp(-2.1*t)
    return env*(tone(t,f)+.51*tone(t,2.003*f)+.18*tone(t,3.018*f)+.11*tone(t,4.23*f))

t=times(24)
wind=(.048*band(t,162,85)+.026*band(t,780,226)+.009*band(t,2840,850))*(.72+.23*tone(t,3/24)+.17*tone(t,5/24))
for i,hz in enumerate([73.417,110,146.83,174.61,220.0,293.67,329.63]):
    pitch=round(hz*24)/24
    wind += .065*(.62+.34*tone(t,(i+1)/24))*(tone(t,pitch)+.54*tone(t,pitch+11/24))
for start,hz in [(0,293.66),(1.55,440),(3.5,659.25),(6,523.25),(9,392),(12,293.66),(14.3,349.23),(15,523.25),(19,220),(20,440)]:
    wind+=.115*chime(np.mod(t-start,24),hz)
write('ridge',wind)
t=times(1.32)
write('wing',(.32*band(t,82,39)+.18*band(t,260,120)+.025*band(t,1870,680))*np.sin(np.pi*t/1.32)**2)
t=times(.65)
write('spark',(.23*band(t,1390,520)+.25*tone(t,560-300*t))*np.exp(-8*t)*(1-np.exp(-140*t)))
t=times(2.5)
write('chord',.27*chime(t,293.66)+.19*chime(t,440)+.15*chime(t,880)+.24*band(t,85,35)*np.exp(-6*t)*np.minimum(t*35,1))
t=times(6)
a=np.zeros(len(t))
for i,f in enumerate([146.83,220,293.66,440,587.33,880,1108.73,1318.51]):
    a+=.18*chime(np.maximum(0,t-i*.195),f)
a+=.16*tone(t,73.416)*np.sin(np.pi*t/6)**2+.24*band(t,165,98)*np.exp(-.5*((t-1.7)/.76)**2)
write('dawn',a)
t=times(.21)
write('step',(.11*band(t,1870,936)+.24*band(t,156,54))*np.exp(-22*t)*(1-np.exp(-400*t)))

# One stroke spans 2.06 seconds. Soft pre-rush, membrane snap, then the
# pressure wave. Include mid-range noise so the stroke reads on laptop speakers.
def bell(t,center,width):
    return np.exp(-.5*((t-center)/width)**2)

def pluck(t,start,decay):
    x=np.maximum(0,t-start)
    return (1-np.exp(-x*135))*np.exp(-x*decay)

t=times(1.53)
air=(.44*band(t,166,98)+.16*band(t,525,245)+.06*band(t,1750,590))*bell(t,.30,.148)
ripple=sum(.096*band(t,1580+i*280,700)*pluck(t,.18+i*.036,15.5) for i in range(6))
x=np.maximum(t-.275,0)
phase=2*np.pi*(47*x+.8*(1-np.exp(-68*x))+3.5*(1-np.exp(-13*x)))
thud=pluck(t,.275,5.35)*(.91*np.sin(phase)+.44*np.sin(phase*2)+.62*band(t,89,39))
roll=.32*band(t,71,36)*bell(t,.48,.31)+.105*band(t,300,80)*bell(t,.53,.27)
write('downstroke',(air+ripple+thud+roll)*np.minimum(1,t*12)*np.minimum(1,(1.53-t)*10))
t=times(1.46)
trill=2*np.pi*np.cumsum(515+410*bell(t,.3,.14)-170*t+18*tone(t,15))/RATE
write('cry',(.26*np.sin(trill)+.11*np.sin(trill*2.02)+.06*np.sin(trill*3.0)+.05*band(t,2100,920))*bell(t,.36,.30)*np.minimum(1,t*9))
t=times(1.85)
travel=2*np.pi*np.cumsum(342-214/(1+np.exp(-19*(t-1.06))))/RATE
rush=.38*band(t,94,52)+.25*band(t,345,113)+.1*band(t,1130,536)+.084*np.sin(travel)
write('rush',rush*bell(t,1.05,.29)+.32*band(t,76,36)*bell(t,1.2,.235))
t=times(.94)
write('tumble',(.46*band(t,734,392)+.7*band(t,121,78)+.55*tone(t,89-43*t))*pluck(t,.014,6.6))
t=times(.48)
write('slide',(.34*band(t,377,170)+.2*band(t,1350,430))*bell(t,.165,.075))

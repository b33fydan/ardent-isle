"""Small mono sources for the living village. Rebuild with Python and NumPy."""
from pathlib import Path
import wave

import numpy as np

rate = 24000
rng = np.random.default_rng(434)
out = Path(__file__).resolve().parents[1] / 'audio'


def save(name, sound):
    with wave.open(str(out / (name + '.wav')), 'wb') as stream:
        stream.setparams((1, 2, rate, 0, 'NONE', ''))
        stream.writeframes((sound * (25500 / abs(sound).max())).astype('<i2').tobytes())


def whistle(length, pitch, rise):
    t = np.arange(int(rate * length)) / rate
    f = pitch + rise * np.sin(3.82*t/length) + 9*np.sin(37*t)
    a = np.cumsum((2*np.pi/rate)*f)
    return np.sin(np.pi*t/length)**1.7 * (np.sin(a)+.28*np.sin(2*a)+.11*np.sin(3*a))


save('hello', np.concatenate([whistle(.139,556,133),np.zeros(870),whistle(.203,748,177)]))
t = np.arange(int(rate*1.6))/rate
env = np.sin(t*np.pi/1.6)**2
wind = np.convolve(rng.standard_normal(len(t)), np.hanning(64), mode='same')
for i in range(23):
    start = rng.uniform(.09,1.49)
    taps = np.exp(-((t-start)/rng.uniform(.007,.043))**2)
    wind += rng.standard_normal(len(t)) * 2.1 * taps
save('rustle', wind * env)
t = np.arange(int(rate*.15))/rate
save('paper_tap', (np.sin(t*4720)+.8*np.sin(t*7098)+rng.standard_normal(len(t))*.75) *
     np.exp(-t*53)*np.minimum(1,t*1400))

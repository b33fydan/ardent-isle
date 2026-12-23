"""Render the Studio's original grass, bank, powder and water Foley. Python, NumPy, SciPy."""
from pathlib import Path
import numpy as np
from scipy import signal
from scipy.io.wavfile import write

OUT = Path(__file__).resolve().parents[2] / "studio/weather"
OUT.mkdir(exist_ok=True)
rng = np.random.default_rng(80917)
sr = 32000
uniform = rng.uniform


def noise(n, low, high):
    filt = signal.butter(2, (low, high), fs=sr, btype="bandpass", output="sos")
    y = signal.sosfilt(filt, rng.normal(size=n))
    return y / (np.std(y) + 1e-8)


def puff(t, start, width):
    return np.exp(-((t - start) / width) ** 2)


def contact(ground):
    # The weight is a low, wide pressure pulse. Hundreds of small blades catch,
    # scrape and release at different times across the pad, then the toe lifts.
    t = np.arange(sr // 2) / sr
    n = len(t)
    water, snow, wet = ground == "water", ground == "powder", ground == "wet"
    pressure = uniform(.055, .080)
    length = uniform(.72, 1.16)
    body = noise(n, 62, 246) * puff(t, pressure, .031)
    rub = puff(t, pressure, .039) + .48 * puff(t, .138*length, .048*length)
    silk = noise(n, 280, 1880 if not snow else 1200) * rub
    y = .84 * body + .27 * silk
    rasp = noise(n, 1750, 6200 if not wet else 4800)
    envelope = np.zeros(n)
    for _ in range(108 if snow else 49):
        start = rng.gamma(1.95, .04*length) + .013
        width = uniform(.0007, .005 if snow else .009)
        envelope += uniform(.04, .46) * puff(t, start, width)
    y += .32 * rasp * envelope * (0.27 if water else 1.)
    # A stem under tension gives a short, irregular high creak as it slips.
    for _ in range(13 if not water else 0):
        start = rng.gamma(2., .045*length)
        f = uniform(850, 3800)
        a = t-start
        y += .28*puff(t,start,uniform(.001,.005))*np.sin(2*np.pi*(f*a+f*18*a*a))
    if snow:
        y += .45 * noise(n, 290, 1120)*envelope
        y += .16 * noise(n, 750, 1380)*puff(t, pressure+.065, .038)
    if wet or water:
        y += (.73 if water else .22)*noise(n, 220, 1850)*puff(t, .122, .065)
        for _ in range(44 if water else 12):
            f = np.exp(uniform(np.log(350), np.log(3600)))
            a = np.maximum(0, t - rng.gamma(2., .064))
            y += uniform(.1,.52)*np.sin(2*np.pi*f*a*(1+4*a))*np.exp(-a*(52+f*.035))
    y *= np.minimum(t/.015, 1) * np.minimum((.50-t)/.075, 1)
    y = np.tanh(y * (.094 / np.sqrt(np.mean(y*y))))
    return y * min(1., .90/np.max(np.abs(y)))


def ambience(rain):
    # Loop a bed of moving seed heads or rain on leaves without a seam.
    t = np.arange(sr * 7) / sr
    n = len(t)
    y = .14 * noise(n,100,760) + .08 * noise(n,1200,6600)
    if rain:
        for _ in range(2200):
            i = rng.integers(0,n-1600)
            a = np.arange(1600) / sr
            y[i:i+1600] += rng.random()**4 * .37 * noise(len(a),620,4600) * np.exp(-a*uniform(62,220))
    else:
        y *= .65+.31*np.sin(3.54*t+1.5*np.sin(t*1.33))
        for _ in range(85):
            i = rng.integers(0,n-8000)
            y[i:i+8000] += rng.random()*.31*noise(8000,1300,7400)*np.hanning(8000)
    # Overlap the extra second with the first.
    fade = np.linspace(0, np.pi/2, sr)
    y[:sr] = y[:sr]*np.sin(fade) + y[-sr:]*np.cos(fade)
    return y[:-sr]


def wav(name, data):
    write(OUT / (name + ".wav"), sr, (np.clip(data, -.98, .98)*32767).astype(np.int16))


if __name__ == "__main__":
    # Fixed half-second PCM slices, cut once on loading. Avoid seeking a
    # compressed stream or reusing the same player while its tail is audible.
    wav("footfalls", np.concatenate([contact(g) for g in ["grass","wet","powder","water"] for _ in range(6)]))
    for name in ["rainfall", "reeds"]:
        wav(name, np.column_stack([ambience(name=="rainfall") for _ in range(2)]))

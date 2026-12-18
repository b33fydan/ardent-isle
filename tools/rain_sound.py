"""Render the First Flame rain loop with python tools/rain_sound.py."""
import wave
from pathlib import Path

import numpy as np

RATE = 32000
LENGTH = RATE * 12
OUT = Path(__file__).resolve().parents[1] / "audio" / "rain.wav"
TAU = 2 * np.pi


def rms(x):
    return np.sqrt(np.mean(x * x))


def render():
    rng = np.random.default_rng(6421)
    phase = np.arange(LENGTH) * TAU / LENGTH
    gust = 1 + .095*np.sin(phase + .8) + .074*np.sin(phase*3) + .041*np.sin(phase*7 + .4)
    hz = np.fft.rfftfreq(LENGTH, 1/RATE)

    # FFT filtering treats the buffer as a circle. Share the distant wash
    # between ears, then let the upper leaves move independently in stereo.
    def wash(low, high):
        spectrum = np.fft.rfft(rng.normal(size=LENGTH))
        spectrum *= (1 - np.exp(-(hz/low)**2)) / (1 + (hz/high)**2)
        signal = np.fft.irfft(spectrum)
        return signal / rms(signal)

    low = wash(99, 306)
    water = wash(290, 1210)
    bed = np.column_stack([
        .46*low*gust + .44*water + .55*wash(180, 1430) + .31*wash(1210, 3490)
        for _ in range(2)
    ])

    # Scatter short impacts and wrap the tails of late drops into the next
    # cycle. A paper fold gives a hollow tap, slate a tighter higher splash.
    def patter(rate, tone, decay, ring):
        layer = np.zeros_like(bed)
        t = np.arange(int(7*decay*RATE)) / RATE
        for start in rng.integers(0, LENGTH, size=rate*12):
            f = tone * rng.uniform(.63, 1.48)
            x = t / (decay * rng.uniform(.64, 1.24))
            env = np.exp(-x) * (1 - np.exp(-x * 18))
            air = rng.normal(size=len(t))
            splash = air + .77*np.roll(air, 1) + .37*np.roll(air, 2)
            tap = np.sin(TAU * f * t * (1 + .075*x)) * np.exp(-x)
            voice = env * (.54*splash + ring*tap) * rng.uniform(.18, 1.)**1.6
            pan = rng.uniform(-.92, .92)
            indices = (start + np.arange(len(t))) % LENGTH
            for ear, side in enumerate((-1, 1)):
                lag = round(max(0., -side*pan) * .00054 * RATE)
                layer[(indices + lag) % LENGTH, ear] += voice * np.sqrt(.5 + side*pan*.42)
        return layer / rms(layer)

    patina = .32*patter(485, 1850, .004, .46)
    paper = .33*patter(79, 690, .012, 1.65)
    slate = .19*patter(34, 1520, .008, 1.14)
    mix = (bed + patina + paper + slate) * gust[:, None]
    curve = (1-np.exp(-(hz/75)**2)) / np.sqrt(1+(hz/5990)**6)
    mix = np.fft.irfft(np.fft.rfft(mix, axis=0)*curve[:, None], axis=0)
    mix = np.tanh(mix * (.15 / rms(mix)))
    return mix * (10**(-22/20) / rms(mix))


if __name__ == "__main__":
    pcm = np.rint(render()*32767).astype("<i2")
    with wave.open(str(OUT), "wb") as stream:
        stream.setparams((2, 2, RATE, 0, "NONE", "not compressed"))
        stream.writeframes(pcm.tobytes())
    print(OUT, "RMS %.2f dBFS" % (20*np.log10(rms(pcm/32768))))

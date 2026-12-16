"""Night air for the walkthrough: a loopable bed of wind over a low paper drone.

Writes isle_world/audio/night.wav. Every component fits the loop a whole number
of times, so the file repeats without a seam.
"""
import os
import wave

import numpy as np

RATE = 22050
SECONDS = 12
HERE = os.path.dirname(os.path.abspath(__file__))


def main():
    rng = np.random.default_rng(1207)
    n = RATE * SECONDS
    t = np.arange(n) / RATE
    # Wind: noise shaped in the frequency domain, which makes it periodic.
    freq = np.fft.rfftfreq(n, 1 / RATE)
    shape = np.zeros_like(freq)
    band = (freq > 70) & (freq < 2400)
    shape[band] = (freq[band] / 260.0) ** -.9 * np.exp(-((np.log(freq[band] / 260.0)) ** 2) / 2.6)
    spectrum = shape * np.exp(1j * rng.uniform(0, 2 * np.pi, len(freq)))
    wind = np.fft.irfft(spectrum, n)
    wind /= np.abs(wind).max()
    swell = .55 + .25 * np.sin(2 * np.pi * 2 * t / SECONDS + .4) + .2 * np.sin(2 * np.pi * 5 * t / SECONDS + 2.1)
    high = np.zeros_like(freq)
    band = (freq > 1800) & (freq < 5200)
    high[band] = 1.0
    hiss = np.fft.irfft(high * np.exp(1j * rng.uniform(0, 2 * np.pi, len(freq))), n)
    hiss /= np.abs(hiss).max()
    shimmer = .5 + .5 * np.sin(2 * np.pi * 3 * t / SECONDS + 1.0)
    # Drone: an open fifth, each partial a whole number of cycles per loop.
    drone = np.zeros(n)
    for cycles, gain in ((881, .5), (1321, .32), (1762, .12), (2643, .05)):
        drone += gain * np.sin(2 * np.pi * cycles * t / SECONDS + rng.uniform(0, 6.28))
    drone *= .75 + .25 * np.sin(2 * np.pi * 1 * t / SECONDS)
    mix = .78 * wind * swell + .05 * hiss * shimmer + .22 * drone
    mix *= .5 / np.abs(mix).max()
    os.makedirs(os.path.join(HERE, '..', 'audio'), exist_ok=True)
    path = os.path.join(HERE, '..', 'audio', 'night.wav')
    with wave.open(path, 'wb') as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(RATE)
        out.writeframes((mix * 32767).astype('<i2').tobytes())
    print('night.wav %.1f s, %.0f KiB' % (SECONDS, os.path.getsize(path) / 1024))


if __name__ == '__main__':
    main()

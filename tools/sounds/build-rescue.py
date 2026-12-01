#!/usr/bin/env python3
"""
The shot that saves a piece (founder, 1 Dec 2026: "a knockback, a sound and a burst, kept for the
shot that saves the item").

Every landed round ticks (hitmark.wav), so the one that mattered sounded like the forty before it.
This one is a blow and its answer: a low thump for the thief thrown off the piece, then the two
struck bells of the reward family, a fourth apart and quick, for the owner who keeps it. Shorter
than reward.wav, which is a gift: this is something the player did.

Run: python3 tools/sounds/build-rescue.py
"""
import math
import os
import struct
import wave

OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'sounds'))
RATE = 22050
LENGTH = 0.46
BELLS = ((0.05, 1046.5), (0.13, 1396.9))


def rescue():
    n = int(RATE * LENGTH)
    out = [0.0] * n
    for i in range(n):
        t = i / RATE
        # The blow: a falling low sine with a short knock of noise-free harmonics on its attack.
        e = math.exp(-t * 22) * min(1.0, t / 0.002)
        s = 0.95 * math.sin(2 * math.pi * (150 * t - 130 * t * t)) * e
        s += 0.25 * math.sin(2 * math.pi * 420 * t) * math.exp(-t * 60)
        for k, (start, f) in enumerate(BELLS):
            if t < start:
                continue
            u = t - start
            b = math.exp(-u * (6.5 if k == len(BELLS) - 1 else 13.0)) * min(1.0, u / 0.003)
            s += 0.55 * math.sin(2 * math.pi * f * u) * b
            s += 0.16 * math.sin(2 * math.pi * f * 2 * u) * b
            s += 0.06 * math.sin(2 * math.pi * f * 3 * u) * b
        out[i] = s * min(1.0, (LENGTH - t) / 0.03)
    return out


def write(name, samples, volume=0.8):
    peak = max(1e-6, max(abs(s) for s in samples))
    data = b''.join(struct.pack('<h', int(max(-1.0, min(1.0, s / peak * volume)) * 32767)) for s in samples)
    with wave.open(os.path.join(OUT, name), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE)
        w.writeframes(data)
    print(f'  {name}  {len(samples) / RATE:.2f}s  {len(data) // 1024} Ko')


write('rescue.wav', rescue())

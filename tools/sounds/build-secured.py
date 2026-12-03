#!/usr/bin/env python3
"""
The theft that worked (V1 scope 3.1: "make it clear when a robbery ... has succeeded").

A thief who carried a piece home and set it on their own shelf heard the same `put` as a player
tidying their own room, and read nothing: the robbery's ending was silent. The victim already has
`alerte-vol.wav`, the defender has `rescue.wav`; the thief's win had no sound of its own.

Two light plucks climbing on tiptoe, then one struck bell that rings: the getaway, then the prize.
In the key of the ledger (C major): G4 and C5 plucked, E6 struck. Smaller than `prestige.wav` and
not the rising fifth of `reward.wav`, which is a gift: this one was taken.

Run: python3 tools/sounds/build-secured.py
"""
import math
import os
import struct
import wave

OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'sounds'))
RATE = 22050
LENGTH = 0.62
PLUCKS = ((0.0, 392.0), (0.07, 523.25))
BELL = (0.15, 1318.5)


def secured():
    n = int(RATE * LENGTH)
    out = [0.0] * n
    for i in range(n):
        t = i / RATE
        s = 0.0
        # The steps: short, damped, warm (two partials), so they read as feet rather than as notes.
        for start, f in PLUCKS:
            if t < start:
                continue
            u = t - start
            e = math.exp(-u * 38) * min(1.0, u / 0.002)
            s += 0.6 * math.sin(2 * math.pi * f * u) * e
            s += 0.18 * math.sin(2 * math.pi * f * 2 * u) * e
        # The prize: the bell partials of the reward family, left to ring.
        start, f = BELL
        if t >= start:
            u = t - start
            b = math.exp(-u * 5.5) * min(1.0, u / 0.003)
            s += 0.55 * math.sin(2 * math.pi * f * u) * b
            s += 0.16 * math.sin(2 * math.pi * f * 2 * u) * b
            s += 0.06 * math.sin(2 * math.pi * f * 3 * u) * b
            # G5 under it, quieter, for body: with the plucks, the bell closes the C major triad.
            s += 0.22 * math.sin(2 * math.pi * 783.99 * u) * b
        out[i] = s * min(1.0, (LENGTH - t) / 0.04)
    return out


def write(name, samples, volume=0.8):
    peak = max(1e-6, max(abs(s) for s in samples))
    data = b''.join(struct.pack('<h', int(max(-1.0, min(1.0, s / peak * volume)) * 32767)) for s in samples)
    with wave.open(os.path.join(OUT, name), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE)
        w.writeframes(data)
    print(f'  {name}  {len(samples) / RATE:.2f}s  {len(data) // 1024} Ko')


write('secured.wav', secured())

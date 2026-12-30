#!/usr/bin/env python3
"""
The raid boss drawing back, windup.wav: a growl rising from C2 to G2 that swells and stops dead (3 Nov).

It is 0.65 s at pitch 1. The client plays it at pitch 0.65 / wind-up seconds, so it ends on the impact
whatever the wind-up lasts: lower and slower for the calm boss (1 s), higher and quicker in rage (0.7 s).
A telegraph you can hear lets a player dodge without looking down, and sound is the cheapest layer of
feedback there is (Jonasson and Purho, "Juice it or lose it").

The founder heard it beside a version made from recordings and kept this one (30 Dec 2026). The blow
itself is in `real/`. Sine partials shaped by an envelope, no samples, mono, 22 kHz.

Run: python3 tools/sounds/build-raid.py
"""
import math
import os
import struct
import wave

OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'sounds'))
RATE = 22050


def write(name, samples, volume=0.9):
    peak = max(1e-6, max(abs(s) for s in samples))
    data = b''.join(struct.pack('<h', int(max(-1.0, min(1.0, s / peak * volume)) * 32767)) for s in samples)
    with wave.open(os.path.join(OUT, name), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE)
        w.writeframes(data)
    print(f'  {name}  {len(samples) / RATE:.2f}s  {len(data) // 1024} Ko')


def windup():
    n = int(RATE * 0.65)
    out = []
    phase1 = phase2 = 0.0
    for i in range(n):
        t = i / RATE
        k = t / 0.65
        f = 65.41 * (98.0 / 65.41) ** k
        phase1 += 2 * math.pi * f / RATE
        phase2 += 2 * math.pi * 3 * f / RATE
        # Swells to the end and stops dead, with 8 ms of release so it does not click.
        env = (k ** 1.6) * min(1.0, (0.65 - t) / 0.008)
        growl = 1 + 0.35 * math.sin(2 * math.pi * 11 * t)
        out.append(env * growl * (math.sin(phase1) + 0.3 * math.sin(phase2)))
    return out


if __name__ == '__main__':
    write('windup.wav', windup(), 0.8)

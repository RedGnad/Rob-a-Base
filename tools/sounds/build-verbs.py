#!/usr/bin/env python3
"""
Four verbs of the loop: the lift, a delivery, GIVE and DROP, BUY and OUTBID.

Game audio's first rule is that an input without a reply reads as an input that did not register,
which is what the founder asked about (5 Sep: "est-ce que chaque input contextuel a un son en feedback ?").

  lift.wav     a short breath upward
  deliver.wav  a padded thud and one warm low note
  put.wav      a soft set-down
  till.wav     two bright notes, the till answering the money

He heard each of them beside a version made from recordings and kept these (30 Dec 2026). The other
verbs this script made are now in `real/`.

All are short, mono, 22 kHz, and cost a few kilobytes: sine partials and a little noise shaped by an
envelope, no samples.

Run: python3 tools/sounds/build-verbs.py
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


def noise(seed=1):
    x = seed
    while True:
        x = (1103515245 * x + 12345) & 0x7fffffff
        yield x / 0x3fffffff - 1.0


def lift():
    """A short breath upward, and nothing else.

    The first one ran half a second with a rising whoosh and a low thud at the top, which is a
    lift in a film. Ours is pressed three times in a row to climb a base, so it has to be a
    tick rather than an event (owner, 5 Sep, "plus court et moins dramatique"). A sixth of a
    second, an airy sweep with a small chirp riding it, no impact at the end.
    """
    n = int(RATE * 0.17)
    out = [0.0] * n
    g = noise(7)
    lp = 0.0
    for i in range(n):
        t = i / RATE
        a = 0.10 + 0.55 * (t / 0.17)
        lp += a * (next(g) - lp)
        env = math.sin(math.pi * min(1.0, t / 0.17)) ** 1.2
        # The chirp sweeps 330 to 660, an octave lower than it did: pressed three times to
        # climb a base, it measured at a kilohertz with a tenth of its energy above 2 kHz
        # (5 Sep), which is a bird, not a lift.
        out[i] = lp * env * 0.55 + 0.30 * math.sin(2 * math.pi * (330 + 330 * t / 0.17) * t) * env
    return out


def deliver():
    """A crate landing at your base: a padded thud and one warm low note.

    This is a sound the player hears often and never has to act on, which the literature
    puts at the quiet end of the scale: "the more frequently a sound occurs in a product,
    the more subtle, shorter, and warmer it needs to be" (Toptal, UX sounds guide), and
    "harmonically complex sounds indicate priority", so a delivery gets one partial, low, and
    no sparkle at all. Lower frequencies read as settled and trustworthy, which is what a
    thing arriving where it belongs should feel like. Under a quarter of a second.
    """
    n = int(RATE * 0.24)
    out = [0.0] * n
    g = noise(41)
    for i in range(n):
        t = i / RATE
        s = 0.0
        if t < 0.04:                                                       # the thud
            s += 0.6 * next(g) * math.exp(-t * 180)
        else:
            next(g)
        s += 0.9 * math.sin(2 * math.pi * 196 * t) * math.exp(-t * 14) * min(1.0, t / 0.01)
        s += 0.25 * math.sin(2 * math.pi * 392 * t) * math.exp(-t * 22)
        out[i] = s
    return out


def put():
    """GIVE and DROP: a soft set-down, low and short, no click."""
    n = int(RATE * 0.16); out = [0.0] * n
    for i in range(n):
        t = i / RATE
        out[i] = 0.8 * math.sin(2 * math.pi * (150 - 40 * t / 0.16) * t) * math.exp(-t * 26)
    return out


def till():
    """BUY and OUTBID: two bright notes, the till answering the money."""
    n = int(RATE * 0.30); out = [0.0] * n
    for i in range(n):
        t = i / RATE
        s = 0.0
        for start, f in ((0.0, 880.0), (0.09, 1320.0)):
            if t >= start:
                u = t - start
                s += 0.55 * math.sin(2 * math.pi * f * u) * math.exp(-u * 13)
                s += 0.2 * math.sin(2 * math.pi * f * 2 * u) * math.exp(-u * 18)
        out[i] = s
    return out


if __name__ == '__main__':
    for name, samples, volume in (('lift', lift(), 0.85), ('deliver', deliver(), 0.7), ('put', put(), 0.8), ('till', till(), 0.8)):
        write(f'{name}.wav', samples, volume)

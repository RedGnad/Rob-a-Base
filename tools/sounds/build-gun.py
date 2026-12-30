#!/usr/bin/env python3
"""Writes the gun's report, the taser's crackle and the door sealing.

The gun was firing the crate-smash clip at half volume, so a shot sounded like a thud on wood; every
tester said the weapons did not feel like anything (3 Sep). A short, bright report leaves the barrel,
and a separate tick answers when the round lands, so the ear tells fire from hit without looking.

    shot.wav     140 ms: a white-noise burst decaying in 25 ms over a 100 Hz thump that
                 decays in 60 ms, soft-clipped so it reads as a report, not a hiss.
    taser.wav    150 ms: an electric crackle: noise gated at 60 Hz with a 3 kHz whine that
                 falls away, so it reads as a zap.
    seal.wav     340 ms: a thud and a metallic ring.

The founder heard each of them beside a version made from recordings and kept these (30 Dec 2026). The
hit marker, the paddle and the turret are now in `real/`. Synthesised, reproducible, no licence.

    python3 tools/sounds/build-gun.py
"""
import math
import os
import random
import struct
import wave

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, '../../assets/sounds'))
RATE = 22050


def write(name, samples):
    with wave.open(os.path.join(OUT, name), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, s)) * 32767)) for s in samples))
    print(f'wrote {name} ({len(samples) / RATE * 1000:.0f} ms)')


def shot():
    random.seed(7)
    n = int(RATE * 0.14)
    out = []
    for i in range(n):
        t = i / RATE
        noise = (random.random() * 2 - 1) * math.exp(-t / 0.025)
        thump = math.sin(2 * math.pi * 100 * t) * math.exp(-t / 0.06) * 0.9
        click = math.exp(-t / 0.002) * 0.6
        s = math.tanh(2.2 * (noise * 0.8 + thump + click))
        out.append(s * 0.95)
    return out


def taser():
    random.seed(13)
    n = int(RATE * 0.15)
    out = []
    for i in range(n):
        t = i / RATE
        gate = 1.0 if (t * 60) % 1 < 0.5 else 0.25     # 60 Hz buzz gating
        noise = (random.random() * 2 - 1) * gate
        # The whine starts at 3 kHz, not 4: measured with a third of its energy above 2 kHz
        # and a 3.6 kHz peak (5 Sep), the harshest file in the set for a cue heard in every
        # fight. Still a zap; less of a drill.
        whine = math.sin(2 * math.pi * (3000 - 1500 * t / 0.15) * t) * 0.45
        env = math.exp(-t / 0.09)
        out.append(math.tanh(1.6 * (noise * 0.8 + whine)) * env * 0.85)
    return out


def seal():
    """The door sealing: a heavy thud and a metallic ring, a third of a second.

    A lock is a low event, not a bright one: the thud carries the weight, the ring says
    metal, and the ring's decay is what makes it read as "shut" rather than "hit".
    """
    random.seed(19)
    n = int(RATE * 0.34)
    out = []
    lp = 0.0
    for i in range(n):
        t = i / RATE
        raw = random.random() * 2 - 1
        lp += (raw - lp) * 0.08                       # heavy low-pass: a padded thud
        thud = math.sin(2 * math.pi * 70 * t) * math.exp(-t / 0.09) * 1.0
        ring = (math.sin(2 * math.pi * 1450 * t) * 0.35 + math.sin(2 * math.pi * 2180 * t) * 0.2) * math.exp(-t / 0.12)
        env = math.exp(-t / 0.16)
        out.append(math.tanh(1.7 * (lp * 1.2 * env + thud + ring)) * 0.92)
    return out


if __name__ == '__main__':
    write('shot.wav', shot())
    write('taser.wav', taser())
    write('seal.wav', seal())

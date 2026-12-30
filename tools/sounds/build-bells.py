#!/usr/bin/env python3
"""Writes the three bells that tell an event apart from the play around it.

  bell.wav      a rush starting, a raid boss arriving
  belt.wav      a rare crate reaching the belt
  mutation.wav  the shimmer laid over a reveal when the piece carries a mutation

Sines, harmonics, exponential decay, 22 kHz mono. The reveals themselves lived here too, until
they were made again from real instruments on 30 Dec 2026 (tools/sounds/real).

    python3 tools/sounds/build-bells.py
"""
import math
import os
import struct
import wave

HERE = os.path.dirname(os.path.abspath(__file__))
RATE = 22050


def bells(path, notes, step_s, decay_s, tail, gain, partials, shimmer=0.0):
    """Notes one after the other. `partials` are the harmonics under each and their weights,
    `shimmer` a high detuned pair held under the tail."""
    n = int(RATE * (step_s * len(notes) + tail))
    buf = [0.0] * n
    for k, freq in enumerate(notes):
        start = int(RATE * step_s * k)
        for i in range(start, n):
            t = (i - start) / RATE
            env = math.exp(-t / decay_s)
            if env < 0.001:
                break
            v = 0.0
            for h, w in enumerate(partials, start=1):
                v += w * math.sin(2 * math.pi * freq * h * t)
            buf[i] += gain * v * env
    if shimmer > 0:
        start = int(RATE * step_s * (len(notes) - 1))
        for freq in (3136.0, 3141.0, 4186.0):
            for i in range(start, n):
                t = (i - start) / RATE
                env = math.exp(-t / (tail * 0.7))
                if env < 0.001:
                    break
                buf[i] += gain * shimmer * env * math.sin(2 * math.pi * freq * t)
    peak = max(1e-6, max(abs(v) for v in buf))
    k = min(1.0, 0.92 / peak)
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(b''.join(struct.pack('<h', int(max(-1.0, min(1.0, v * k)) * 32767)) for v in buf))
    return os.path.getsize(path)


if __name__ == '__main__':
    out = os.path.abspath(os.path.join(HERE, '../../assets/sounds'))
    # A rare crate reaching the belt: two rising notes, short and quiet, because a player at
    # their base cannot see the band change colour (the rush bell exists for the same reason).
    belt = bells(os.path.join(out, 'belt.wav'), [1174.7, 1567.98], step_s=0.075, decay_s=0.13,
                 tail=0.22, partials=(1.0, 0.28, 0.10), gain=0.26)
    # A mutated pull, whatever its tier: a high shimmer laid OVER the sting, never a sting of
    # its own. Fourteen timbres would ask the ear to learn a vocabulary nothing teaches, and
    # the rarity ladder is what the ear is already reading; one extra layer says "and this one
    # is special" without touching that ladder (owner, 5 Sep).
    # Measured on 5 Sep with forty-four percent of its energy above 2 kHz for a second: a
    # shimmer is allowed to be bright, it is not allowed to be a full second of treble.
    mutation = bells(os.path.join(out, 'mutation.wav'), [2637.0, 3136.0, 3520.0], step_s=0.075, decay_s=0.26,
                     tail=0.60, partials=(1.0, 0.22, 0.08), gain=0.20, shimmer=0.08)
    # The bell: a rush starting, a raid boss arriving. Both used to play the common reveal, so
    # the loudest event in the venue spoke in the voice of the most ordinary one. Two bell
    # notes, G5 up to C6, in the same key as everything else.
    bell = bells(os.path.join(out, 'bell.wav'), [783.99, 1046.5], step_s=0.16, decay_s=0.32, tail=0.45,
                 partials=(1.0, 0.4, 0.18, 0.07), gain=0.32)
    for name, size in (('belt', belt), ('mutation', mutation), ('bell', bell)):
        print(f'{name + ".wav":18s} {size / 1024:6.1f} KB')

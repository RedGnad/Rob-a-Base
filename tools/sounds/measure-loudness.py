#!/usr/bin/env python3
"""Every effect as it is heard: the loudest 400 ms in LUFS, at each volume the code plays it.

    python3 tools/sounds/measure-loudness.py        needs numpy and ffmpeg

A sound of the player's own is heard at that level whatever the camera (src/client/sfx.ts, `playOwn`).
A sound placed in the world is heard at that level from a metre away, and falls as one over the distance.
"""
import glob
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '../..'))
sys.path.insert(0, os.path.join(HERE, 'real'))
from kit import RATE, centroid, loud, pcm  # noqa: E402

source = '\n'.join(open(f, encoding='utf-8').read() for f in glob.glob(os.path.join(ROOT, 'src/**/*.ts*'), recursive=True))
played = {}
for pattern, where in (
        (r"(?:playOwn|cue)\('([a-z-]+)', ([0-9.]+)", 'own'),
        (r"\['([a-z-]+)', ([0-9.]+)\]", 'own'),                                             # the tables: verbs, reveals
        (r"sounds/([a-z-]+)\.wav'[^\n]*?volume: (?:volumeInitial\()?([0-9.]+)", 'world'),
        (r"emitter\('assets/sounds/([a-z-]+)\.wav', ([0-9.]+)", 'world')):
    for name, volume in re.findall(pattern, source):
        played.setdefault(name, set()).add((float(volume), where))

rows = []
for name, uses in played.items():
    files = sorted(glob.glob(os.path.join(ROOT, f'assets/sounds/{name}-[0-9].ogg'))) or glob.glob(os.path.join(ROOT, f'assets/sounds/{name}.wav'))
    if not files:
        continue
    takes = [pcm(f) for f in files]
    for volume, where in sorted(uses):
        heard = max(loud(x * volume) for x in takes)
        rows.append((heard, name, len(takes), len(takes[0]) / RATE, sum(centroid(x) for x in takes) / len(takes), volume, where))
print(f'{"sound":18s} {"takes":>5s} {"length":>7s} {"centroid":>9s} {"volume":>7s} {"heard at":>9s}  where')
for heard, name, takes, length, middle, volume, where in sorted(rows, reverse=True):
    print(f'{name:18s} {takes:5d} {length:6.2f}s {middle:6.0f} Hz {volume:7.2f} {heard:9.1f}  {where}')

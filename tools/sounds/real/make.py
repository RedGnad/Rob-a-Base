#!/usr/bin/env python3
"""The effects made from real recordings, one block per sound.

The founder on the computed ones, 30 Dec 2026: well placed, but "peu agreable a l'oreille". These keep
the same notes at the same moments and at the same loudness; what changes is the matter: a real
wooden crate, real coins, a marimba, a glockenspiel, a harp and hand chimes, each left to fall to
silence instead of being cut. He heard every one of them beside the sound it replaces before it
entered the game, and that is the rule for the next ones.

    python3 tools/sounds/real/make.py        numpy, ffmpeg with libvorbis, and the recordings of SOURCES.md

Writes `assets/sounds/<name>-<take>.ogg`. The number of takes is `src/client/takes.ts`.
"""
import os
import subprocess
from concurrent.futures import ThreadPoolExecutor

import numpy as np

from kit import FFMPEG, HERE, RATE, centroid, end, fall, filt, level, loud, pitch, put, rise, take

OUT = os.path.abspath(os.path.join(HERE, '../../../assets/sounds'))

# The volume the code plays each one at. A file is written louder by as much, so what is heard is the
# loudness asked for in `add`.
VOLUME = {
    'hit': .75, 'burst': .9, 'coin': .6, 'take': .6, 'slot': .8, 'tick': .45, 'reel': .6, 'land': .8,
    'reveal': .85, 'reveal-uncommon': .79, 'reveal-rare': .6, 'reveal-big': 1, 'reveal-legendary': 1,
    'reveal-huge': 1, 'reveal-secret': 1
}
# The last blow and the break are heard at the same instant: together they stay under full scale.
CEILING = {'hit': .68, 'burst': .74, 'land': .6}

G4, A4, C5, D5, E5, G5, A5, B5 = 392.0, 440.0, 523.25, 587.33, 659.26, 783.99, 880.0, 987.77
C6, D6, E6, G6, C7, E7, G7, C8 = 1046.5, 1174.66, 1318.5, 1567.98, 2093.0, 2637.0, 3136.0, 4186.0


# ---------------------------------------------------------------- the instruments

def tone(x, low, high):
    """The note a recording really gives, looked for between two bounds, in Hz."""
    n = 1 << 17
    y = np.pad(x[int(.03 * RATE):int(.03 * RATE) + 40000], (0, n))[:n]
    size = np.abs(np.fft.rfft(y * np.hanning(n)))
    a, b = np.searchsorted(np.fft.rfftfreq(n, 1 / RATE), [low, high])
    k = a + int(size[a:b].argmax())
    left, top, right = np.log(size[k - 1:k + 2] + 1e-12)
    return (k + 0.5 * (left - right) / (left - 2 * top + right)) * RATE / n


def bank(files):
    return [(take(name), tone(take(name), low, high)) for name, low, high in files]


GLOCKENSPIEL = bank([
    ('glock_medium_C5_01.wav', 1000, 1100), ('glock_medium_G5_01.wav', 1500, 1650),
    ('glock_medium_C6_01.wav', 2050, 2180), ('glock_medium_G6_01.wav', 3050, 3280),
    ('glock_medium_C7_01.wav', 4100, 4350)])
MARIMBA = bank([
    ('Marimba_hit_Outrigger_C4_med_01.wav', 500, 550), ('Marimba_hit_Outrigger_G4_med_01.wav', 750, 820),
    ('Marimba_hit_Outrigger_C6_med_01.wav', 2050, 2150)])
HARP = bank([
    ('KSHarp_G3_mf1.wav', 185, 205), ('KSHarp_C5_mf1.wav', 500, 540), ('KSHarp_E5_mf1.wav', 640, 670),
    ('KSHarp_G5_mf1.wav', 760, 800)])
CHIMES = bank([
    ('sus_C5_r01_main.wav', 1030, 1065), ('sus_E5_r01_main.wav', 1300, 1340), ('sus_C6_r01_main.wav', 2060, 2120)])
CAJON = {k: take(f'Cajon_hit{k}.wav') for k in (
    '1_f_rr1', '1_f_rr2', '1_mp_rr1', '1_mp_rr2', '2_f_rr1', '2_mp_rr1', '3_f_rr1', '3_f_rr2', '3_mp_rr1', '3_mp_rr2')}
CRATES = [take(f'{i}_242154-hq.ogg') for i in (66777, 66778, 66779, 66780)]
COINS = [take('343462_1400623-hq.ogg'), take('630018_12715066-hq.ogg')]
WOOD = [take(f'wood_click_pp_rr{i}.wav') for i in (1, 2, 3)]
WOOD_FULL = take('wood_click_mp.wav')


# ---------------------------------------------------------------- the bench

def note(instrument, hz, hold=.02, tau=.12, soft=2.0):
    """A note of an instrument, from its nearest recording, with a soft start and a fall of its own."""
    x, recorded = min(instrument, key=lambda s: abs(np.log2(hz / s[1])))
    return fall(rise(pitch(x, hz / recorded), soft), hold, tau)


def notes(instrument, hz, step, at=0.0, **shape):
    return [(at + i * step, note(instrument, f, **shape)) for i, f in enumerate(hz)]


def lay(total, parts):
    """Parts laid on one track: (moment, sound) or (moment, sound, gain)."""
    x = np.zeros(int(total * RATE))
    for p in parts:
        put(x, p[1], p[0], p[2] if len(p) > 2 else 1.0)
    return x


def warm(x, high, low=70):
    return filt(x, f'highpass=f={low}', f'lowpass=f={high}:p=1', f'lowpass=f={high * 1.6:.0f}:p=2')


def _small_room():
    t = np.arange(int(.5 * RATE)) / RATE
    x = np.random.default_rng(1).standard_normal(len(t)) * np.exp(-t / .07)
    x = filt(x, 'highpass=f=350', 'lowpass=f=5200')
    return x / np.sqrt((x ** 2).sum())


ROOM = _small_room()


def room(x, wet, keep):
    """The same small room around every sound, so they belong together."""
    n = len(x) + len(ROOM)
    y = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ROOM, n), n)
    late = int(.009 * RATE)
    z = np.zeros(n + late)
    z[:len(x)] += x
    z[late:] += wet * y
    return z[:int(keep * RATE)]


SOUNDS = {}


def add(name, x, lufs):
    SOUNDS.setdefault(name, []).append(level(end(x), lufs, CEILING.get(name, .85)))


# ---------------------------------------------------------------- the gestures

# Hitting the crate: a wooden box struck by hand, with a short crack of a real crate over it.
for box, crate, tune, crack in (
        ('1_f_rr1', 0, 1.55, .92), ('1_f_rr2', 2, 1.62, 1.0), ('1_mp_rr2', 3, 1.70, .96),
        ('1_f_rr1', 1, 1.68, 1.05), ('1_f_rr2', 3, 1.52, .9), ('1_mp_rr1', 0, 1.60, 1.1)):
    x = lay(.34, [
        (0, fall(pitch(CAJON[box], tune), .045, .065)),
        (.001, fall(pitch(CRATES[crate], crack * .85), .012, .028), .34),
        (0, fall(pitch(WOOD_FULL, .40 * crack), .01, .03), .22)])
    add('hit', room(warm(x, 5200, 90), .07, .34), -22.5)

# Breaking it: the crate itself, four times, on the box's low knock.
for k in range(4):
    x = lay(.78, [
        (0, fall(pitch(CRATES[k], .95), .16, .17)),
        (0, fall(pitch(CAJON['3_f_rr1' if k % 2 else '3_f_rr2'], 1.25), .03, .07), .55)])
    add('burst', room(warm(x, 6500, 80), .08, .78), -17.0)

# Banking the takings: C E G climbing on marimba and glockenspiel, real coins touching on the way.
for k, (first, second, much) in enumerate(((.50, .43, .9), (.46, .40, 1.0), (.54, .45, .8), (.48, .38, 1.1))):
    climb = (C6, E6, G6)
    bells = lay(.52, [(t, y, .8 + .1 * i) for i, (t, y) in enumerate(notes(GLOCKENSPIEL, climb, .05, tau=.085))])
    bells = warm(bells, 2700, 250)
    metal = filt(lay(.52, [
        (.0, fall(pitch(COINS[0], first), .03, .05), .8 * much),
        (.06 + .008 * k, fall(pitch(COINS[1], second), .02, .06), .7 * much),
        (.115, fall(pitch(COINS[0], first * .9), .02, .05), .5 * much)]),
        'highpass=f=2200', 'lowpass=f=5200:p=1', 'lowpass=f=7000:p=2')
    wood = lay(.52, [(t, y, .85) for t, y in notes(MARIMBA, climb, .05, tau=.06)]
               + [(t, fall(pitch(WOOD[(k + i) % 3], .62), .004, .010), .20) for i, t in enumerate((0, .05, .10))])
    x = wood + bells / np.abs(bells).max() * .75 + metal / np.abs(metal).max() * .13
    add('coin', room(x, .08, .52), -21.5)

# Picking up your own piece: one round marimba note and its fifth, barely touched.
for k in range(3):
    x = lay(.30, [
        (0, note(MARIMBA, E5, .01, .06, 5)),
        (.004 * k, note(MARIMBA, B5, .01, .045, 6), .34),
        (0, fall(pitch(WOOD[k], .55), .005, .016), .42),
        (0, fall(pitch(CAJON['1_mp_rr1'], 2.1), .01, .02), .30)])
    add('take', room(warm(x, 3400, 110), .08, .30), -26.5)

# Your piece going onto your shelf: a box set down on wood, low and short, and one soft note over it.
for k, box in enumerate(('3_mp_rr1', '3_mp_rr2', '2_mp_rr1')):
    x = lay(.42, [
        (0, fall(pitch(CAJON[box], 1.75), .02, .04)),
        (0, fall(pitch(WOOD[k], .36), .008, .028), .30),
        (.05, note(MARIMBA, G5, .02, .11, 3), .62),
        (.05, note(HARP, G5, .02, .10, 3), .25)])
    add('slot', room(warm(x, 4200, 90), .09, .42), -19.5)

# A button: a wood block, almost nothing.
for k in range(3):
    add('tick', warm(lay(.07, [(0, fall(pitch(WOOD[k], C6 / 1365), .006, .010))]), 3600, 300), -35.5)

# The strip going by: a small wooden tongue for each card, then the stop.
for k, block in enumerate((0, 1, 2, 0)):
    x = lay(.11, [
        (0, note(MARIMBA, C5, .004, .016, 1.2), .55),
        (0, fall(pitch(WOOD[block], .70 + .025 * k), .005, .012), .9)])
    add('reel', warm(x, 3600, 200), -31.0)
for box in ('1_mp_rr2', '1_f_rr2'):
    x = lay(.26, [
        (0, fall(pitch(CAJON[box], 1.35), .02, .05)),
        (0, fall(pitch(WOOD_FULL, .5), .01, .03), .35),
        (0, note(MARIMBA, C5 / 2, .01, .06), .35)])
    add('land', room(warm(x, 3000, 80), .07, .26), -22.5)


# ---------------------------------------------------------------- finding a piece, one step per rarity
# Wood first, then bells, then harp and chimes, each step with one more thing than the last.

for longer in (0, .01):
    x = lay(.34, [(t, y, (.85, 1)[i]) for i, (t, y) in enumerate(notes(MARIMBA, (A5, D6), .070, tau=.07 + longer))])
    add('reveal', room(warm(x, 4200, 200), .10, .34), -22.0)
for longer in (0, .01):
    x = lay(.44, [(t, y, .8 + .1 * i) for i, (t, y) in enumerate(notes(MARIMBA, (A5, D6, E6), .070, tau=.085 + longer))])
    add('reveal-uncommon', room(warm(x, 4400, 200), .10, .44), -20.5)
x = lay(.72, [(t, y, .8 + .1 * i) for i, (t, y) in enumerate(notes(MARIMBA, (A5, D6, G6), .080, tau=.12))]
        + [(.16, note(GLOCKENSPIEL, G6, .03, .20), .55), (.08, note(GLOCKENSPIEL, D6, .02, .12), .22)])
add('reveal-rare', room(warm(x, 5200, 200), .12, .72), -18.5)


def run_up(seconds):
    """A harp climbing to the first bell: the breath before the answer (src/shared/reveal.ts, RISER_MS)."""
    scale = [G4, A4, C5, D5, E5, G5, A5, C6, D6, E6]
    n = len(scale)
    return [(seconds * (i / n) ** .9, note(HARP, hz, .01, .10), .20 + .45 * (i / n) ** 1.5) for i, hz in enumerate(scale)]


def great(name, total, breath, climb, step, tau, chord, blow, sparkle, lufs):
    """Epic and above: a run up, bells climbing over marimba and harp, chimes held on the last one."""
    parts = run_up(breath)
    parts += [(t, y, .62 + .05 * i) for i, (t, y) in enumerate(notes(GLOCKENSPIEL, climb, step, breath, hold=.03, tau=tau))]
    parts += [(t, y, .60) for t, y in notes(MARIMBA, [hz for hz in climb if hz <= 1600], step, breath, hold=.02, tau=.10)]
    parts += [(t, y, .35) for t, y in notes(HARP, [hz / 2 for hz in climb], step, breath, hold=.05, tau=.22)]
    last = breath + step * (len(climb) - 1)
    parts += [(last, note(CHIMES, hz, .15, total * .34, 8), .26) for hz in chord]
    parts += [(last + .05 + .07 * i, note(GLOCKENSPIEL, hz, .02, .20, 4), sparkle * .8 ** i)
              for i, hz in enumerate((G7, C8, G7, E7))]
    if blow:
        parts += [
            (breath, fall(pitch(CAJON['3_f_rr1'], 1.1), .05, .12), blow),
            (breath, fall(pitch(CAJON['2_f_rr1'], 1.5), .03, .07), blow * .6),
            (breath, note(HARP, C5 / 2, .15, .40), .5)]
    x = warm(lay(total, parts), 6200, 60)
    t = np.arange(len(x)) / RATE
    x *= np.where(t < total - .35, 1, np.cos((t - total + .35) / .35 * np.pi / 2).clip(0) ** 2)
    add(name, room(x, .14, total), lufs)


great('reveal-big', 1.11, .22, (C6, E6, G6, C7), .085, .24, (C6,), 0, .05, -16.0)
great('reveal-legendary', 1.45, .28, (C6, E6, G6, C7, E7), .085, .28, (C6, G6), 0, .07, -14.6)
great('reveal-huge', 2.06, .34, (G5, C6, E6, G6, C7, E7), .095, .32, (C6, G6, C7), .55, .09, -13.8)
great('reveal-secret', 2.39, .38, (G5, C6, E6, G6, C7, E7, G7), .095, .36, (C6, E6, G6, C7), .6, .11, -13.2)


# ---------------------------------------------------------------- the files

def write(job):
    name, k, x = job
    path = os.path.join(OUT, f'{name}-{k}.ogg')
    subprocess.run([FFMPEG, '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-',
                    '-c:a', 'libvorbis', '-q:a', '6', '-fflags', '+bitexact', '-flags:a', '+bitexact', path],
                   input=(x / VOLUME[name]).astype('<f4').tobytes(), check=True)
    return os.path.getsize(path)


if __name__ == '__main__':
    jobs = [(name, k, x) for name, all_takes in SOUNDS.items() for k, x in enumerate(all_takes, 1)]
    with ThreadPoolExecutor(4) as pool:
        sizes = list(pool.map(write, jobs))
    print('sound              takes  length  heard at    centroid  volume')
    for name, all_takes in SOUNDS.items():
        x = all_takes[0]
        middle = np.mean([centroid(y) for y in all_takes])
        print(f'{name:18s} {len(all_takes):4d}  {len(x) / RATE:5.2f}s  {loud(x):6.1f} LUFS  {middle:5.0f} Hz  {VOLUME[name]}')
    print(f'{len(jobs)} files, {sum(sizes) / 1024:.0f} KB')

#!/usr/bin/env python3
"""The effects made from real recordings, one block per sound.

The founder on the computed ones, 30 Dec 2026: well placed, but "peu agreable a l'oreille". These keep
the same notes at the same moments and at the same loudness; what changes is the matter, and it is the
one seen on screen: a real wooden crate, real coins, a hammer on steel, a high voltage spark, a revolver,
brass, bells and bars of metal, each left to fall to silence instead of being cut. He hears each one beside
the sound it replaces and chooses, and that is the rule for the next ones: ten computed ones stayed
(`tools/sounds/build-*.py`).

    python3 tools/sounds/real/make.py        numpy, ffmpeg with libvorbis, and the recordings of SOURCES.md

Writes `assets/sounds/<name>-<take>.ogg`. The number of takes is `src/client/takes.ts`.
"""
import os
import subprocess
from concurrent.futures import ThreadPoolExecutor

import numpy as np

from kit import FFMPEG, HERE, RATE, centroid, cut, end, fall, filt, glide, leave, level, loud, pitch, put, rise, swell, take

OUT = os.path.abspath(os.path.join(HERE, '../../../assets/sounds'))

# The volume the code plays each one at. A file is written louder by as much, so what is heard is the
# loudness asked for in `add`.
VOLUME = {
    'hit': .75, 'burst': .9, 'coin': .6, 'take': .6, 'slot': .8, 'tick': .45, 'reel': .6, 'land': .8,
    'reveal': .85, 'reveal-uncommon': .79, 'reveal-rare': .6, 'reveal-big': 1, 'reveal-legendary': 1,
    'reveal-huge': 1, 'reveal-secret': 1,
    'mutation': .75, 'knock': .85, 'back': .75, 'hum': .6, 'zap': .8, 'draw': .75, 'holster': .7, 'slap': .8, 'hitmark': .7,
    'ward': .55, 'secured': .85, 'rescue': .85, 'reward': .85, 'prestige': .9, 'bell': .8, 'belt': .7, 'slam': .9
}
# The last blow and the break are heard at the same instant: together they stay under full scale.
CEILING = {'hit': .68, 'burst': .74, 'land': .6}
# A file never comes nearer to full scale than this.
FILE_PEAK = .93

G3, C4, G4, A4, C5, D5, E5, G5, A5, B5 = 196.0, 261.63, 392.0, 440.0, 523.25, 587.33, 659.26, 783.99, 880.0, 987.77
C6, D6, E6, F6, G6, A6 = 1046.5, 1174.66, 1318.5, 1396.91, 1567.98, 1760.0
C7, D7, E7, G7, A7, C8 = 2093.0, 2349.32, 2637.0, 3136.0, 3520.0, 4186.0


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
SPARK = take('189630_2816253-hq.ogg', at=.3)
SPARKS = [cut('403252_7809148-hq.ogg', a, b) for a, b in ((.778, 1.10), (1.690, 2.0), (2.270, 2.70))]
LEATHER = cut('415304_932959-hq.ogg', .705, .925, .005, .08)
CLOTH = cut('494797_4682121-hq.ogg', .06, .27, .02, .10)
DRUM = take('BDrumNew_hit_v7_rr1_Sum.wav')
WIND_CHIMES = pitch(cut('windchimes_asc1.wav', 2.55, 3.75, .03, .7), .78)
# Metal and energy, for the second batch.

def struck(name, at=.05):
    return take(name, .003, at)


VIBES = [(struck(f'Vibes_hard_{k}_v2_rr1_Main.wav'), hz) for k, hz in (('G3', G4), ('D4', D5), ('A4', A5), ('C5', C6), ('E5', E6))]
BELLS = [(struck('TB_hit_G4_v2_1.wav'), G4), (struck('TB_hit_C5_v2_1.wav'), C5)]
STABS = [(struck(f'Sum_SHTrumpet_stac_{k}_v3_rr1.wav', .12), hz) for k, hz in (('D4', D5), ('F4', 703), ('A4', 887))]
TRUMPET = [(struck(f'Sum_SHTrumpet_sus_{k}_v3_rr1.wav', .12), hz) for k, hz in (('F4', 697.5), ('C5', 1047.5))]
TROMBONE = [(struck('tenortbn_sus_C3_v3_1.wav', .12), 261.8)]
ANVIL = [struck(f'Anvil_Hit{i}_v2_rr1_Mid.wav') for i in (1, 2, 3)]
HAMMERS = [struck(f'hammer_0{i}.ogg') for i in (1, 2, 4)]
STEEL, PLATE = struck('metal_hit_03.ogg'), struck('metal_hit_05.ogg')
CLANK = struck('metal_slam_01.ogg')
PINGS = [filt(struck(f'impactMetal_light_00{i}.ogg'), 'highpass=f=500') for i in (3, 0, 2)]
COCK = [cut('111676_1046667-hq.ogg', .108, .33, .002, .05), cut('111676_1046667-hq.ogg', .345, .60, .002, .08)]
CYLINDER = cut('795313_2825355-hq.ogg', .872, 1.12, .003, .04)
HISS, CHUFF = cut('234782_3501487-hq.ogg', .30, 1.40, .02, .3), struck('623817_12923717-hq.ogg')
STONE = struck('513694_914915-hq.ogg', .4)
SLAPS = [struck('826444_17732385-hq.ogg'), struck('522596_3482490-hq.ogg')]
STUN_GUN = cut('264779_2886479-hq.ogg', .117, .30, .002, .03)
# A force field, a laser and a shock wave exist nowhere: these are the work of sound designers.
FIELDS = [filt(struck(f'forceField_00{i}.ogg'), 'highpass=f=90') for i in (0, 1, 2, 4)]
FIELD_HZ = (189, 141, 231, 198)
FIELD_BLOW = struck('787866_15956618-hq.ogg')
LASERS = [struck(f'laserSmall_00{i}.ogg') for i in (1, 2)]
WAVE, BOOM = struck('528816_11537497-hq.ogg'), struck('lowFrequency_explosion_001.ogg')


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


def mellow(x, high=7000, low=90):
    """Takes the edge off without taking the metal out: one gentle slope, where `warm` cuts."""
    return filt(x, f'highpass=f={low}', f'lowpass=f={high}:p=1')


def field(i, hz):
    """A force field humming at a note."""
    return pitch(FIELDS[i], hz / FIELD_HZ[i])


def slide(i, first, last, seconds):
    """A force field whose hum goes from one note to another."""
    return glide(FIELDS[i], first / FIELD_HZ[i], last / FIELD_HZ[i], seconds)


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


def cue(name, x, lufs):
    """The same, for the second batch: every one leaves on a curve, under the ceiling of its own file."""
    CEILING[name] = FILE_PEAK * VOLUME[name]
    add(name, leave(x, min(.12, .35 * len(x) / RATE)), lufs)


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


# ---------------------------------------------------------------- the second batch, 30 Dec 2026
# In the matter seen on screen. A first version, made of wood, was refused the same day: "des son de bois au
# lieux d'avoir des sont de metal ou d'energie". Metal is known by how long it rings, so the falls are longer here.

# BUILD: a hammer on steel. The blow is dull, the steel sings after it, C6 over G5.
for hammer, tune in ((0, 1.0), (1, .97), (2, 1.03)):
    steel = lay(.52, [
        (0, fall(pitch(ANVIL[2], C6 / 1243 * tune), .05, .15), .80), (0, fall(pitch(ANVIL[1], G5 / 1452 * tune), .02, .10), .20),
        (0, fall(pitch(STEEL, G5 / 892 * tune), .03, .09), .62)])
    blow = mellow(fall(pitch(HAMMERS[hammer], .62 * tune), .02, .05), 2600, 130)
    cue('knock', room(lay(.52, [(0, filt(steel, 'highpass=f=150', 'lowpass=f=2500:p=2')), (0, blow, .80)]), .06, .52), -24.0)

# A rare crate reaching the belt: D6 G6 far off, and the crate on the steel.
cue('belt', leave(room(mellow(lay(.72, [
    (0, fall(pitch(STEEL, .60), .02, .08), .50), (0, fall(pitch(CLANK, .8), .01, .05), .30),
    (.05, note(GLOCKENSPIEL, D6, .02, .16), .60), (.125, note(GLOCKENSPIEL, G6, .03, .22), .70),
    (.05, note(CHIMES, D6, .03, .14, 5), .25), (.125, note(CHIMES, G6, .04, .20, 5), .30)]), 5600, 130), .12, .72), .25), -21.5)

# RECOVER: the energy pulls it back, three bars coming down, then its foot on the floor.
cue('back', room(mellow(lay(.66, [
    (0, swell(slide(2, C5, C4 * .9, .24), .16, .02, .03), .55),
    (0, note(VIBES, G5, .02, .13), .55), (.065, note(VIBES, E5, .02, .13), .55), (.13, note(VIBES, C5, .02, .16), .60),
    (.22, fall(pitch(STEEL, .74), .02, .09), .85), (.22, fall(pitch(CLANK, .85), .015, .05), .55),
    (.22, note(VIBES, G4, .02, .20), .45)]), 5600, 90), .08, .66), -17.0)

# A gift: G5 then D6, struck on metal.
cue('reward', leave(room(mellow(lay(1.10, [
    (0, note(VIBES, G5, .03, .24), .60), (.10, note(VIBES, D6, .05, .40), .62),
    (0, note(VIBES, G4, .04, .28), .38), (.10, note(VIBES, D5, .05, .36), .38),
    (0, note(GLOCKENSPIEL, G5, .03, .20), .50), (.10, note(GLOCKENSPIEL, D6, .05, .32), .62),
    (.10, note(CHIMES, D6, .10, .32, 6), .30), (.17, note(GLOCKENSPIEL, D7, .02, .14, 3), .08)]), 6200, 110), .11, 1.10), .35), -13.6)

# The theft that worked: two steps on tiptoe, then the prize rings, with its gold.
gold = filt(lay(1.15, [
    (.15, fall(pitch(COINS[0], .60), .05, .14)), (.215, fall(pitch(COINS[1], .66), .04, .12), .7),
    (.29, fall(pitch(COINS[0], .70), .03, .10), .5)]), 'highpass=f=1800', 'lowpass=f=6500:p=1')
x = lay(1.15, [
    (0, note(VIBES, G4, .02, .13), .62), (.07, note(VIBES, C5, .02, .15), .68),
    (.15, note(VIBES, E6, .05, .42), .62), (.15, note(VIBES, E5, .05, .36), .50), (.15, note(GLOCKENSPIEL, E6, .05, .32), .55),
    (.15, note(CHIMES, E6, .12, .36, 6), .32), (.24, note(GLOCKENSPIEL, E7, .02, .16, 3), .08)])
cue('secured', leave(room(mellow(x, 6500, 120) + gold / np.abs(gold).max() * .30, .11, 1.15), .35), -14.0)

# The shot that saves a piece: the thief thrown off it by a wave, then two bells for its owner.
cue('rescue', leave(room(mellow(lay(.98, [
    (0, fall(pitch(FIELD_BLOW, C4 / 288), .05, .10), .95), (0, fall(pitch(WAVE, 1.25), .04, .07), .50),
    (0, fall(field(0, C4), .05, .14), .50), (0, fall(pitch(SPARKS[0], .8), .02, .03), .25),
    (.07, note(VIBES, C6, .03, .24), .55), (.15, note(VIBES, F6, .05, .34), .55),
    (.07, note(GLOCKENSPIEL, C6, .03, .16), .45), (.15, note(GLOCKENSPIEL, F6, .05, .28), .55),
    (.15, note(CHIMES, F6, .08, .28, 6), .24)]), 6000, 70), .10, .98), .3), -13.8)

# Prestige, the only fanfare: brass, C E G and the octave held, bells over it, and a wave going out.
climb, held = ((0, C5), (.13, E5), (.26, G5), (.42, C6)), .42
parts = [(t, note([stab], hz, .09, tau, 3), g) for (t, hz), stab, tau, g in zip(climb, STABS, (.05, .05, .06), (.62, .66, .70))]
parts += [(held, note(TRUMPET, hz, hold, .30, 4), g) for hz, hold, g in ((C6, .55, .62), (E5, .50, .42), (G5, .50, .34))]
parts += [(held, note(TROMBONE, C4, .55, .30, 4), .46), (0, note(TROMBONE, C4, .30, .06, 4), .34)]
parts += [(t, note(VIBES, hz, .04, .30), .40) for t, hz in climb]
parts += [(t, note(GLOCKENSPIEL, hz * 2, .04, .26), .34 + .08 * i) for i, (t, hz) in enumerate(climb)]
parts += [(held, note(BELLS, C5, .30, .60, 2), .42), (held, note(CHIMES, C6, .25, .60, 8), .30), (held, note(CHIMES, G6, .25, .60, 8), .18)]
parts += [(held, fall(pitch(WAVE, .9), .10, .20), .55), (held - .20, swell(slide(1, FIELD_HZ[1], C4, 1.10), .20, .15, .30), .50)]
parts += [(held + .10 + .08 * i, note(GLOCKENSPIEL, hz, .02, .24, 4), .09 * .85 ** i) for i, hz in enumerate((G6, C7, E7, G7, C8))]
cue('prestige', leave(room(mellow(lay(2.4, parts), 5600, 70), .12, 2.4), .7), -12.2)

# A rush, a boss: two great bells, G then C, heard across the square.
cue('bell', leave(room(mellow(lay(1.75, [
    (0, note(BELLS, G4, .20, .45), .80), (.18, note(BELLS, C5, .35, .60)),
    (0, note(CHIMES, G5, .10, .30, 3), .34), (.18, note(CHIMES, C6, .20, .42, 3), .42),
    (0, note(VIBES, G5, .04, .25), .25), (.18, note(VIBES, C6, .06, .35), .30)]), 5600, 150), .12, 1.75), .6), -15.5)

# The turret, and STEAL: a discharge, thrown.
for k in (0, 1):
    cue('zap', room(mellow(lay(.34, [
        (0, fall(pitch(SPARKS[k], .92), .05, .045)), (0, fall(pitch(SPARK, .85), .02, .03), .55),
        (0, fall(pitch(STUN_GUN, .80 + .06 * k), .04, .04), .42), (0, fall(pitch(LASERS[k], .78), .05, .06), .55),
        (.01, fall(field(2, C5), .03, .07), .28)]), 6000, 150), .07, .34), -17.5)

# A round that lands: C7, on metal.
for ping, recorded in zip(PINGS, (2980, 2641, 2998)):
    cue('hitmark', mellow(lay(.26, [
        (0, pitch(ping, C7 / recorded)), (0, fall(pitch(ANVIL[0], .52), .01, .07), .30)]), 5200, 450), -24.5)

# A round a shield turns away: a blow on a force field.
for k, (i, hz) in enumerate(((2, C5), (3, D5), (0, C5))):
    cue('ward', room(mellow(lay(.40, [
        (0, fall(field(i, hz), .03, .10), .95), (0, fall(pitch(FIELD_BLOW, 1.7 + .12 * k), .02, .05), .50),
        (0, fall(pitch(PINGS[k], .80), .006, .05), .34), (0, fall(pitch(SPARKS[k], 1.1), .01, .02), .20)]), 6000, 180), .08, .40), -28.5)

# The paddle: a slap, a real one.
for k, tune in enumerate((.66, .64)):
    cue('slap', room(mellow(lay(.24, [
        (0, fall(pitch(SLAPS[k], tune), .03, .04)), (0, fall(pitch(SLAPS[1 - k], .50), .02, .035), .60)]), 3400, 120), .07, .24), -18.0)

# Drawing: leather let go, then the hammer pulled back. Putting away: cloth, the cylinder turning, then the seat.
cue('draw', mellow(lay(.38, [
    (0, rise(LEATHER, 8), .60), (.085, fall(pitch(COCK[0], .66), .05, .05), .75), (.200, fall(pitch(COCK[1], .60), .02, .06), .85),
    (.200, fall(pitch(STEEL, .95), .004, .05), .22)]), 2400, 170), -26.0)
cue('holster', mellow(lay(.44, [
    (0, CLOTH, .45), (.03, fall(pitch(CYLINDER, .60), .18, .05), .36), (.250, fall(pitch(COCK[1], .46), .02, .06), .85),
    (.250, fall(pitch(STEEL, .62), .01, .07), .55)]), 3400, 130), -24.0)

# The boss's blow: the ground, the drum under it, and the wave that leaves.
cue('slam', leave(room(mellow(lay(1.2, [
    (0, filt(fall(DRUM, .10, .16), 'highpass=f=70'), .62), (0, fall(pitch(STONE, .80), .12, .12), .80),
    (0, fall(WAVE, .16, .20), .95), (0, fall(pitch(BOOM, 1.4), .06, .12), .55),
    (.03, swell(glide(FIELDS[1], 3.4, 1.5, 1.0), .03, .12, .22), .55)]), 4200, 70), .09, 1.2), .4), -15.0)

# A mutation: small chimes brushed by a hand, over whatever the box gave.
cue('mutation', leave(room(warm(lay(1.30, [
    (0, fall(WIND_CHIMES, 0, .55), .75),
    (0, note(GLOCKENSPIEL, E7, .02, .16, 2), .30), (.05, note(GLOCKENSPIEL, G7, .02, .18, 2), .28),
    (.10, note(GLOCKENSPIEL, A7, .03, .26, 2), .28)]), 4300, 700), .12, 1.30), .5), -17.5)

# The fuser taking something in: its cogs take, steam goes, and two soft bars sound under it. Five of them
# climbed over the machine at first (founder, 30 Dec 2026: « il faut juste un peu calmer le carillon »).
cue('hum', room(mellow(lay(.98, [
    (0, fall(pitch(PLATE, .70), .02, .08), .75), (0, fall(pitch(CYLINDER, .58), .30, .06), .85),
    (.02, fall(pitch(CHUFF, .95), .16, .10), 1.0625), (.26, swell(HISS, .10, .16, .13), .525),
    (0, note(VIBES, C5, .03, .20, 18), .1512), (.255, note(VIBES, E5, .03, .20, 18), .1512)]), 5200, 110), .08, .98), -19.6)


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

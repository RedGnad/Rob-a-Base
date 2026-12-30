# Sound ledger

Every effect the scene plays, measured, with the rule that decided its shape and its volume.
Regenerate any file with the tool named beside it; measure the set again with
`measure-loudness.py`, which reads the volumes from the code.

## The rules, and where they come from

1. **The more often a cue plays, the less intrusive it must be.** Google Design, "Sound &
   Touch: Design Beyond the Screen": "the more often an interaction happens, the less
   intrusive that sound or haptic should be", and "not every button you press ... results in a
   sound", silence being the audio equivalent of white space.
2. **Frequent means short, subtle and warm.** Toptal, "Sound Advice: A Quick Guide to
   Designing UX Sounds": "the more frequently a sound occurs in a product, the more subtle,
   shorter, and warmer it needs to be"; a micro-interaction sound "should never last more than
   0.3 seconds longer than its associated animation"; "harmonically complex sounds indicate
   priority", so a cue that needs no answer stays simple; and "users can, and will, mute apps
   that have repetitively aggravating sounds".
3. **One key for the whole family.** A Sound Effect, Bjørn Jacobsen: interface cues out of
   tune with the music had players quitting a minute or two earlier in an informal test; tune
   the cues to one key, and remove any sample that stands out from its siblings.
4. **One sound per act, played once.** Ours: the act's sound plays on the server's
   confirmation and never also on the press; the press keeps the click every button has.

5. **Real matter, never a computed tone.** The founder, 30 Dec 2026: the moments and the intentions are
   right, "les sons en eux meme restent assez peu agreable a l'oreille". A new effect is made from
   recordings, keeps the notes and the moment of the one it replaces, ends in silence instead of being
   cut, and has several takes when it is heard often. He hears it beside the old one before it enters
   the game.

The key is **C major**: C, D, E, G, A across the octaves. Every tonal cue below sits on it.

## Where a sound is heard from

Both apps listen from the camera, and a placed sound falls as one over its distance to it, from one
metre on (unity-explorer: the `AudioListener` of `Character Camera.prefab` and Unity's own curve;
godot-explorer: `dcl_audio_source`; read 30 Dec 2026). So there are two kinds:

- **The player's own** (`playOwn`, `cue`, `tic`): what they did, or what is told to them alone. `global`,
  so the numbers below are what is heard in every view. Until 30 Dec 2026 they hung on the player's
  body, 4.8 m in front of the third person camera, 13 dB under the ledger and under the music.
- **Placed in the world**: the gun, the turret's zap, the door's seal, the boss, the fuser, the tink of
  the pot, a rescue by someone else. The number is what is heard from a metre away.

## The music

| File | Piece | Tool | Length | Loudness | Range | Peak | Volume | Heard at |
|---|---|---|---|---|---|---|---|---|
| music.ogg | "Call to Adventure", Kevin MacLeod, CC BY 4.0 | level-music.py | 244.5 s | -15.6 LUFS | 6.5 LU (16.1 before) | -1.7 dBFS | 0.19 | -30 LUFS |

It stays under the effects, the button's click and the reel's excepted, and has its own switch
(`src/client/music.ts`). It changes key every few bars, so rule 3 cannot tie the cues to it: they
keep C major among themselves.

## Classes

| Class | Heard | Shape it is allowed |
|---|---|---|
| press | every button, dozens a minute | under 80 ms, one knock, quiet |
| frequent | the loop's own verbs: collect, pick up, place, build, lift, crate smash, reel tick, delivery | the gesture under 0.2 s, then a short fall to silence; warm (centroid under ~2 kHz); several takes |
| act | steal, buy, fuse, recover, lock, shots, holster | under 0.35 s, may be brighter, a single meaning each |
| event | rush and raid bell, belt announcement, robbed, reveal stings | may ring, may climb, may be complex |

## Made from recordings

`real/make.py`, from the recordings of `real/SOURCES.md`, 30 Dec 2026. Volume is the multiplier in code;
heard at is the loudest 400 ms with it.

| Sound | Takes | Class | Length | Centroid | Volume | Heard at | Matter |
|---|---|---|---|---|---|---|---|
| tick | 3 | press | 0.07 s | 1079 Hz | 0.45, 0.35 refused | -35.5 LUFS | wood block |
| reel | 4 | frequent | 0.11 s | 552 Hz | 0.6 | -31.0 | marimba tongue, wood block |
| hit | 6 | frequent | 0.34 s | 583 Hz | 0.75 smash, 0.9 hurt, 0.7 verb | -22.5 | cajon, a crack of the crate |
| land | 2 | frequent | 0.26 s | 280 Hz | 0.8, 0.5 a crate reaching its control | -22.7 | cajon, wood block, low marimba |
| coin | 4 | frequent | 0.52 s | 1963 Hz | 0.6 | -21.5 | C6 E6 G6 on marimba and glockenspiel, coins |
| take | 3 | frequent | 0.30 s | 664 Hz | 0.6 | -26.5 | E5 and its fifth on marimba |
| slot | 3 | frequent | 0.42 s | 793 Hz | 0.8 | -19.5 | cajon, then G5 on marimba and harp |
| burst | 4 | event | 0.78 s | 1660 Hz | 0.9 | -17.3 | a wooden crate broken open |
| reveal | 2 | event | 0.34 s | 1136 Hz | 0.85 | -22.0 | two marimba notes |
| reveal-uncommon | 2 | event | 0.44 s | 1269 Hz | 0.79 | -20.5 | three |
| reveal-rare | 1 | event | 0.72 s | 1671 Hz | 0.6 | -18.5 | three, and a glockenspiel |
| reveal-big (Epic) | 1 | event | 1.11 s | 2134 Hz | 1 | -16.0 | harp run, four bells, a hand chime |
| reveal-legendary | 1 | event | 1.45 s | 2102 Hz | 1 | -14.6 | harp run, five bells, two chimes |
| reveal-huge (Mythic) | 1 | event | 2.06 s | 1482 Hz | 1 | -13.8 | the same over a low blow, three chimes |
| reveal-secret | 1 | event | 2.39 s | 1489 Hz | 1 | -13.3 | seven bells, four chimes |

The run up of the last four lasts what `RISER_MS` says in `src/shared/reveal.ts`: the piece comes on
stage as it ends.

## Still computed

Before and after the pass of 5 Sep. Volume is the multiplier in code.

| File | Class | Tool | Duration | Centroid Hz before / after | >2 kHz before / after | Volume before / after | Change |
|---|---|---|---|---|---|---|---|
| tink.wav | frequent | build-tink.py | 0.25 s, played at pitch 1.6 | 1350 | 13 % | 0.12, from the coin | the takings' own sound until 30 Dec, now only the coin landing in the pot |
| put.wav, knock.wav | frequent | build-verbs.py | 0.16, 0.18 s | under 365 | 0 to 3 % | 0.7 to 0.85 | none, already warm |
| lift.wav | frequent | build-verbs.py | 0.17 s | 1020 / 938 | 10 % / 11 % | 0.85 / 0.7 | chirp an octave down |
| deliver.wav | frequent | build-verbs.py | 0.24 s | 457 | 4 % | 0.7 | new: one low partial, a padded thud |
| zap.wav | act | build-gun.py | 0.11 s | 1680 / 1387 | 32 % / 27 % | 0.9 / 0.8 | whine from 3.8 kHz, not 5.2 |
| taser.wav | act | build-gun.py | 0.15 s | 1804 / 1577 | 36 % / 29 % | 0.85 | whine from 3 kHz, not 4 |
| hitmark.wav | act | build-gun.py | 0.06 s | 1613 / 1198 | 28 % / 6 % | 0.85 / 0.7 | E6 and A6 instead of 1.8 and 2.6 kHz |
| shot.wav | act | build-gun.py | 0.14 s | 432 | 6 % | 0.8 / 0.7 | loudest file (RMS -6.8 dB), quieter |
| slap.wav | act | build-gun.py | 0.09 s | 414 | 4 % | 0.85 | none |
| seal.wav | act | build-gun.py | 0.34 s | 345 | 6 % | 1.0 / 0.7 door, 0.9 / 0.7 verb | RMS -9.5 dB at full volume, quieter |
| hum.wav | act | build-verbs.py | 0.34 s | 372 | 0 % | 0.75 / 0.6 | RMS -9.2 dB, quieter |
| till.wav, back.wav | act | build-verbs.py | 0.30 s | 1075, 314 | 8 %, 0 % | 0.8 / 0.7, 0.8 / 0.75 | quieter |
| draw.wav, holster.wav | act | build-verbs.py | 0.19, 0.21 s | 1267, 476 | 14 %, 5 % | 0.75, 0.7 | new on 5 Sep |
| bell.wav | event | build-bells.py | 0.77 s | 902 | 8 % | 0.8 rush, 0.85 raid | new: G5 to C6; both used to play the common reveal |
| slam.wav | event | build-raid.py | 0.55 s | 89 | 0.2 % | 0.9, from the boss | new on 3 Nov: G2 falling to C2, the telegraphed slam landing (RMS -14.2 dB) |
| windup.wav | event | build-raid.py | 0.65 s at pitch 1 | 126 | 0.2 % | 0.8, from the boss | new on 3 Nov: C2 rising to G2, played at pitch 0.65 / wind-up seconds so it ends on the slam (RMS -11.1 dB) |
| belt.wav | event | build-bells.py | 0.37 s | 1180 | 9 % | 0.7 | now one crate in sixty, not one in nine |
| alerte-vol.wav | event | none (23 Aug) | 0.27 s | 741 | 1 % | 1.0 | none |
| mutation.wav | event | build-bells.py | 0.97 → 0.82 s | 1481 / 1477 | 44 % | 0.75 | shimmer trimmed; the notes are high by design |

`alerte-vol.wav` has no generator: it predates the tools.

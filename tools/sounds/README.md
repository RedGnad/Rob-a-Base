# Sound ledger

Every effect the scene plays, measured, with the rule that decided its shape and its volume.
`real/make.py` makes the effects and `level-music.py` levels the music; measure the set again with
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

5. **Made from real matter, and chosen by ear.** The founder, 30 Dec 2026: the moments and the intentions
   are right, "les sons en eux meme restent assez peu agreable a l'oreille". A new effect is made from
   recordings, keeps the notes and the moment of the one it replaces, ends in silence instead of being
   cut, and has several takes when it is heard often. He hears it beside the one it would replace and
   chooses before it enters the game. He took the first fifteen as they were, then seventeen of the next
   twenty-seven: for the other ten the computed sound stayed.
6. **The matter is the one on screen.** The same day, on a first version made of wood: "pour beaucoup de
   cas on a des son de bois au lieux d'avoir des sont de metal ou d'energie". A wooden crate sounds of
   wood; a steel floor, a machine and a revolver of metal; a field and a ray of energy. What tells a
   material by ear is how its sound decays (Klatzky, Pai and Krotkov, "Perception of Material from
   Contact Sounds", Presence 9(4), 2000, abstract), so a metal keeps its ring: it is never cut to the
   length of a knock. Energy has no recording: its fields, lasers and waves are sound designers' effects.

The key is **C major**: C, D, E, G, A across the octaves. Every tonal cue below sits on it.

## Where a sound is heard from

Both apps listen from the camera, and a placed sound falls as one over its distance to it, from one
metre on (unity-explorer: the `AudioListener` of `Character Camera.prefab` and Unity's own curve;
godot-explorer: `dcl_audio_source`; read 30 Dec 2026). So there are two kinds:

- **The player's own** (`playOwn`, `cue`, `tic`): what they did, or what is told to them alone. `global`,
  so the numbers below are what is heard in every view. Until 30 Dec 2026 they hung on the player's
  body, 4.8 m in front of the third person camera, 13 dB under the ledger and under the music.
- **Placed in the world** (`placeSound`, `playPlaced`, `playAt`): the turret's zap, the door's seal, the boss,
  the fuser, the tink of the pot, a rescue by someone else. The number is what is heard from a metre away.

Every take has an emitter of its own, and a sound with a single take has two: the desktop client does not
start over a source that is still playing, so one emitter asked twice within its length is heard once.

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
| act | steal, buy, fuse, recover, lock, shots, holster | the gesture under 0.35 s, then a short fall to silence; may be brighter; a single meaning each |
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
| mutation | 1 | event | 1.30 s | 4876 Hz | 0.75 | -17.5 | small wind chimes over E7 G7 A7 on glockenspiel, laid on the reveal |
| knock | 3 | frequent | 0.52 s | 1375 Hz | 0.85 | -24.0 | BUILD: a hammer on steel, an anvil ringing C6 over G5 |
| back | 1 | act | 0.66 s | 655 Hz | 0.75 | -17.0 | a force field falling, G5 E5 C5 on vibraphone, a metal foot set down |
| hum | 1 | act | 0.98 s | 1099 Hz | 0.6, 0.45 from the machine | -19.6 | cogs and steam, C5 then E5 struck softly on vibraphone |
| zap | 2 | act | 0.34 s | 1308 Hz | 0.8 | -17.5 | a high voltage spark, a stun gun, a laser |
| draw | 1 | act | 0.38 s | 1633 Hz | 0.75 | -26.0 | a pistol leaving a leather holster, a revolver cocked |
| holster | 1 | act | 0.44 s | 1316 Hz | 0.7 | -24.1 | a jacket's cloth, a revolver's cylinder turning |
| slap | 2 | act | 0.24 s | 2223 Hz | 0.8 | -18.2 | a slap |
| hitmark | 3 | act | 0.26 s | 2207 Hz | 0.7 | -24.5 | C7 on metal |
| ward | 3 | act | 0.40 s | 593 Hz | 0.55 | -28.5 | the round a shield turns away: a blow on a force field, C5 or D5 |
| secured | 1 | event | 1.15 s | 1034 Hz | 0.85 | -14.0 | G4 C5 then E6 on vibraphone, glockenspiel and coins |
| rescue | 1 | event | 0.98 s | 1387 Hz | 0.85, 0.8 from a rescue by someone else | -13.8 | a blow on a force field and its wave, then C6 F6 on vibraphone and glockenspiel |
| reward | 1 | event | 1.10 s | 889 Hz | 0.85 | -13.6 | G5 D6 on vibraphone, glockenspiel and hand chime |
| prestige | 1 | event | 2.40 s | 1140 Hz | 0.9 | -12.2 | C5 E5 G5 C6 on trumpet, the octave held over a trombone, bells and a wave: the only fanfare |
| bell | 1 | event | 1.75 s | 1133 Hz | 0.8 rush, 0.85 raid | -15.5 | G4 C5 on tubular bells |
| belt | 1 | event | 0.72 s | 1830 Hz | 0.7 | -21.5 | D6 G6 on glockenspiel, far off, a crate on steel |
| slam | 1 | event | 1.20 s | 214 Hz | 0.9, from the boss | -15.1 | the ground, a big bass drum, a shock wave |

The run up of the last four reveals (Epic, Legendary, Mythic, Secret) lasts what `RISER_MS` says in
`src/shared/reveal.ts`: the piece comes on stage as it ends.

## Computed, and kept

One file each, `<name>.wav`, the same bytes as before 30 Dec 2026.

| Sound | Class | Tool | Length | Centroid | Volume | Heard at | What it is |
|---|---|---|---|---|---|---|---|
| put | frequent | build-verbs.py | 0.16 s | 111 Hz | 0.8, 0.7 dropped | -20.5 LUFS | a low set-down, no click |
| lift | frequent | build-verbs.py | 0.17 s | 1989 Hz | 0.7, 0.55 travel | -19.1 | an airy sweep, a chirp from 330 Hz up |
| deliver | frequent | build-verbs.py | 0.24 s | 199 Hz | 0.7 | -20.6 | a padded thud, G3 |
| tink | frequent | build-tink.py | 0.25 s, played at pitch 1.6 | 2566 Hz | 0.12, from the coin | -35.0 | C6 E6 G6 |
| till | act | build-verbs.py | 0.30 s | 1337 Hz | 0.7 | -17.9 | A5 then E6 |
| seal | act | build-gun.py | 0.34 s | 499 Hz | 0.7 | -14.0 | a thud and a metallic ring |
| shot | act | build-gun.py | 0.14 s, played at pitch 0.9 | 146 Hz | 0.8 | -13.3 | a burst of noise over a thump |
| taser | act | build-gun.py | 0.15 s, played at pitch 0.9 | 2624 Hz | 0.8 | -15.7 | noise gated at 60 Hz, a whine from 3 kHz down |
| alerte-vol | event | none: it predates the tools (23 Aug) | 0.27 s | 718 Hz | 1, 0.8 on return | -15.1 | the alarm of a theft |
| windup | event | build-raid.py | 0.65 s at pitch 1 | 82 Hz | 0.8, from the boss | -10.9 | C2 up to G2, played at pitch 0.65 / wind-up seconds so it ends on the slam |

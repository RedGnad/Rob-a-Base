import { engine, AudioSource, Entity, Transform } from '@dcl/sdk/ecs'
import { loadingView } from './loading'
import { keepApart } from './sfx'

/*
  The music of the world (founder, 29 Dec 2026: « Oui il nous faut une musique ! », « Et une option
  pour la couper »).

  One piece, low under the effects, then a few minutes of silence, then the piece again. One player
  stayed 411 minutes on 29 Dec 2026 (server log), and a loop with no end is what makes people mute a
  game. Minecraft leaves 10 to 20 minutes between two pieces (minecraft.fandom.com/wiki/Music, read
  29 Dec 2026); a visit here is shorter, so the silence is too.

  It has its own switch beside the effects' one: Game Accessibility Guidelines, "Provide separate
  volume controls or mutes for effects, speech and background / music", and Xbox Accessibility
  Guideline 105. The choice is saved with the profile, and nothing plays before it is known.

  Two habits of the clients decide how it is written (their sources, read 30 Dec 2026):
    - `currentTime` is never set, so never `AudioSource.playSound`, which sets it. On the phone a
      playing source starts again from that time at every write (godot-explorer,
      `dcl_audio_source.rs`, `apply_audio_props`), and a fade is thirty writes.
    - Both clients turn `playing` back to false when the piece ends. An app that would not say so must
      not leave the world silent for good, so the length of the piece calls the end too.
*/
/** "Call to Adventure" by Kevin MacLeod, chosen by the founder on 30 Dec 2026 (NOTICE.md, tools/sounds/README.md). */
const TRACK = 'assets/sounds/music.ogg'
/** The file's own length: tools/tests/music.test.ts reads it and compares. */
const TRACK_MS = 244_500
/** The file measures -15.6 LUFS and is heard at -30, under every effect (-27 to -17). */
const VOLUME = 0.19
const FADE_IN_MS = 3_000
const REST_MIN_MS = 2 * 60_000
const REST_MAX_MS = 4 * 60_000
/** How long the file may take to arrive before the length alone calls the end. */
const LATE_MS = 20_000
const TICK_S = 0.1

/** Off until the server has said what this player chose. */
export const musicView = { on: false }

let emitter: Entity | null = null
let startedAt = 0
let nextAt = 0

export function setMusic(on: boolean): void {
  if (musicView.on === on) return
  musicView.on = on
  // Switched on by hand, it is heard at once: a press that answers with silence reads as broken.
  if (on) nextAt = 0
  else stop()
}

function start(now: number): void {
  if (emitter === null) {
    emitter = engine.addEntity()
    // A sound with no Transform never plays, a global one included (docs, AudioSource).
    Transform.create(emitter)
    keepApart(emitter)
  }
  AudioSource.createOrReplace(emitter, { audioClipUrl: TRACK, playing: true, loop: false, global: true, volume: 0 })
  startedAt = now
}

function stop(): void {
  startedAt = 0
  if (emitter !== null && AudioSource.get(emitter).playing === true) AudioSource.getMutable(emitter).playing = false
}

export function setupMusic(): void {
  let acc = 0
  engine.addSystem((dt) => {
    acc += dt
    if (acc < TICK_S) return
    acc = 0
    // Never behind the loading picture.
    if (!musicView.on || !loadingView.assetsReady || !loadingView.placed) return
    const now = Date.now()
    if (startedAt === 0 || emitter === null) {
      if (now >= nextAt) start(now)
      return
    }
    const source = AudioSource.get(emitter)
    if (source.playing !== true || now - startedAt > TRACK_MS + LATE_MS) {
      stop()
      nextAt = now + REST_MIN_MS + Math.random() * (REST_MAX_MS - REST_MIN_MS)
      return
    }
    const volume = VOLUME * Math.min(1, (now - startedAt) / FADE_IN_MS)
    if (Math.abs((source.volume ?? 0) - volume) > 0.001) AudioSource.getMutable(emitter).volume = volume
  })
}

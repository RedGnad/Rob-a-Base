import { engine, AudioSource, Entity, Transform } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { OWN_SOUNDS, OwnSound, filesOf, nextTake, pitchOf } from './takes'

/**
 * One switch for every sound effect the scene makes.
 *
 * The literature is unanimous on the failure this guards against: "users can, and will, mute
 * apps that have repetitively aggravating sounds" (Toptal, UX sounds guide), and a game that
 * cannot be muted from inside is muted from outside, along with everything else. The owner
 * asked for the switch in the menu (5 Sep), and it has to be ONE switch, because sounds are
 * played from a dozen places: the cue helper, the juice emitters, the belt bell, the rush
 * bell, the seal, the holster, the reveal.
 *
 * Two mechanisms, because emitters exist before and after the switch is thrown:
 *
 *   - `sfxView.on` is read by `playOwn`, so a sound of the player's asked for while muted is
 *     simply not started;
 *   - `setSfx` walks every AudioSource in the engine and writes its volume to zero, keeping
 *     the value it had, so the sounds placed in the world, which are replayed directly, go
 *     quiet without a change at each of their call sites. Unmuting writes them back.
 *
 * The choice is the player's, so it travels with the profile: the client sends `setPrefs`,
 * the server stores it, and the `index` message brings it back on every visit.
 *
 * The music is not an effect and has its own switch (music.ts): its emitter is kept apart.
 */
export const sfxView = { on: true }

const volumes = new Map<Entity, number>()
const apart = new Set<Entity>()

/** An emitter this switch passes over. */
export function keepApart(e: Entity): void { apart.add(e) }

export function setSfx(on: boolean): void {
  if (sfxView.on === on) return
  sfxView.on = on
  for (const [e] of engine.getEntitiesWith(AudioSource)) {
    if (apart.has(e)) continue
    const a = AudioSource.getMutableOrNull(e)
    if (a === null) continue
    if (!on) {
      volumes.set(e, a.volume ?? 1)
      a.volume = 0
      a.playing = false
    } else {
      const v = volumes.get(e)
      if (v !== undefined) a.volume = v
    }
  }
  if (on) volumes.clear()
}

/*
  The player's own sounds are heard AT THE EAR, never from the player's body.

  Both apps listen from the camera and let a placed sound fall as one over the distance, from one
  metre on (unity-explorer: the AudioListener sits on the Main Camera and a pooled AudioSource keeps
  Unity's own curve; godot-explorer, `dcl_audio_source`: "volume * min(1, unit_size / distance)", both
  read 30 Dec 2026). These sounds hung on the body, about 4.8 m in front of the third person camera
  (its orbit is 4.5 m wide), so they were heard 13 dB under the ledger, and the music, which does not
  fall, covered them. In first person they were at the ledger. `global` takes the distance away, and
  both views hear the same mix.

  They still sit one metre in front of the camera and nowhere else: on the phone a global sound keeps
  its direction (Godot pans by it even with the attenuation off), so one left at the corner of the map
  slides from ear to ear as the player turns.
*/
export function putAtTheEar(e: Entity): void {
  Transform.create(e, { parent: engine.CameraEntity, position: Vector3.create(0, 0, 1) })
}

const voices = new Map<OwnSound, { emitters: Entity[]; rested: number[] }>()

/**
 * One emitter per take of every own sound, made once so that the first play is not late: a client
 * fetches a clip when its source appears.
 */
export function setupOwnSounds(): void {
  for (const name of OWN_SOUNDS) {
    const emitters = filesOf(name).map((clip) => {
      const e = engine.addEntity()
      putAtTheEar(e)
      AudioSource.create(e, { audioClipUrl: clip, playing: false, loop: false, global: true, volume: 0 })
      return e
    })
    voices.set(name, { emitters, rested: emitters.map((_, i) => i) })
  }
}

/** Something the player did, or that is told to them alone. The volumes are the ledger's (tools/sounds/README.md). */
export function playOwn(name: OwnSound, volume: number, pitch = 1): void {
  const voice = voices.get(name)
  if (voice === undefined || !sfxView.on) return
  const e = voice.emitters[nextTake(voice.rested, Math.random())]
  const source = AudioSource.getMutable(e)
  source.volume = volume
  source.pitch = pitch * pitchOf(name, Math.random())
  AudioSource.playSound(e, source.audioClipUrl)
}

/**
 * Replay an emitter placed in the world, and be heard EVERY time.
 *
 * Writing `playing = false` then `playing = true` on a mutable does not retrigger. Both writes
 * land in the same frame, so only the final state is ever serialized, and the CRDT layer drops
 * a component whose bytes match the last ones it sent: `createGetCrdtMessagesForLww` in
 * `@dcl/ecs/dist/engine/lww-element-set-component-definition.js` compares against `lastSentData`
 * and `continue`s on a match. `getMutableOrNull` only marks the entity dirty, it never clears
 * that snapshot. Measured on the version we ship: the first press emits one message, every
 * press after it emits zero. The sound then only comes back when something else happens to
 * touch the component, which is why it worked for a while and then stopped.
 *
 * `AudioSource.playSound` goes through `createOrReplace`, which deletes the snapshot, so the
 * message always leaves. The SDK states the contract itself: "Always emits a CRDT PUT, so
 * repeated calls with identical parameters reliably retrigger playback."
 *
 * The clip is read back from the emitter, so an entity keeps the sound it was built with, and
 * `playSound` carries the rest of the component over untouched, including the volume the mute
 * switch wrote. A muted scene stays muted.
 */
export function replay(e: Entity | null): void {
  if (e === null) return
  const a = AudioSource.getOrNull(e)
  if (a === null) return
  AudioSource.playSound(e, a.audioClipUrl)
}

/** The volume an emitter created NOW should carry: zero while muted, so it joins the silence. */
export function volumeInitial(voulu: number, e: Entity): number {
  if (sfxView.on) return voulu
  volumes.set(e, voulu)
  return 0
}

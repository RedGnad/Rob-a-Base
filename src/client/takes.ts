/*
  The game's effects: the files each is made of, and which one plays next.

  Most are made from real recordings (tools/sounds/real). A gesture made every second sounds like a
  machine when the same file answers each time: the frequent ones have several takes of the same
  gesture, and those that carry no tune also stray a little in pitch.

  Pure, so that tools/tests/takes.test.ts can hold it against the files on the disk.
*/

/**
 * Made from recordings: `<name>-1.ogg` to `<name>-<files>.ogg`. `drift` is how far a play may stray
 * in pitch, up or down; a tune never strays.
 */
export const TAKES = {
  hit: { files: 6, drift: 0.03 },
  burst: { files: 4, drift: 0.03 },
  coin: { files: 4, drift: 0 },
  take: { files: 3, drift: 0 },
  slot: { files: 3, drift: 0 },
  tick: { files: 3, drift: 0.03 },
  reel: { files: 4, drift: 0.03 },
  land: { files: 2, drift: 0 },
  reveal: { files: 2, drift: 0 },
  'reveal-uncommon': { files: 2, drift: 0 },
  'reveal-rare': { files: 1, drift: 0 },
  'reveal-big': { files: 1, drift: 0 },
  'reveal-legendary': { files: 1, drift: 0 },
  'reveal-huge': { files: 1, drift: 0 },
  'reveal-secret': { files: 1, drift: 0 },
  mutation: { files: 1, drift: 0 },
  knock: { files: 3, drift: 0.03 },
  back: { files: 1, drift: 0 },
  hum: { files: 1, drift: 0 },
  zap: { files: 2, drift: 0.03 },
  draw: { files: 1, drift: 0 },
  holster: { files: 1, drift: 0 },
  slap: { files: 2, drift: 0.03 },
  hitmark: { files: 3, drift: 0.03 },
  ward: { files: 3, drift: 0.03 },
  secured: { files: 1, drift: 0 },
  rescue: { files: 1, drift: 0 },
  reward: { files: 1, drift: 0 },
  prestige: { files: 1, drift: 0 },
  bell: { files: 1, drift: 0 },
  belt: { files: 1, drift: 0 },
  slam: { files: 1, drift: 0 }
} as const

/**
 * Computed, one file each: `<name>.wav`. The founder heard each one beside a version made from
 * recordings and kept these (30 Dec 2026).
 */
export const COMPUTED = [
  'alerte-vol', 'deliver', 'lift', 'put', 'seal', 'shot', 'taser', 'till', 'tink', 'windup'
] as const

type Recorded = keyof typeof TAKES
export type Sound = Recorded | (typeof COMPUTED)[number]
/** Heard from their place in the world and nowhere else: the boss's blow, the coin reaching the pot. */
type PlacedOnly = 'slam' | 'windup' | 'tink'
export type OwnSound = Exclude<Sound, PlacedOnly>

const PLACED_ONLY: readonly string[] = ['slam', 'windup', 'tink'] satisfies PlacedOnly[]
export const SOUNDS: Sound[] = [...(Object.keys(TAKES) as Recorded[]), ...COMPUTED]
export const OWN_SOUNDS = SOUNDS.filter((name): name is OwnSound => !PLACED_ONLY.includes(name))

function isRecorded(name: Sound): name is Recorded { return name in TAKES }

export function filesOf(name: Sound): string[] {
  if (!isRecorded(name)) return [`assets/sounds/${name}.wav`]
  return Array.from({ length: TAKES[name].files }, (_, i) => `assets/sounds/${name}-${i + 1}.ogg`)
}

/**
 * What each emitter of a sound carries. A single take gets two emitters: the desktop client leaves a
 * source that is playing where it is instead of starting it over (unity-explorer,
 * `UpdateAudioSourceSystem.cs`, `HandleSDKChanges`, read 30 Dec 2026), so two purchases answered
 * within the length of that sound would be heard as one.
 */
export function clipsOf(name: Sound): string[] {
  const files = filesOf(name)
  return files.length > 1 ? files : [files[0], files[0]]
}

/** The pitch of one play, for `roll` between 0 and 1. */
export function pitchOf(name: Sound, roll: number): number {
  return isRecorded(name) ? 1 + (roll * 2 - 1) * TAKES[name].drift : 1
}

/**
 * The next take: one at random among the half that has rested longest. `rested` holds the takes in
 * the order they were last heard, oldest first, and is updated.
 *
 * So no take follows itself, and none is asked again while it may still be sounding (`clipsOf`).
 */
export function nextTake(rested: number[], roll: number): number {
  const [take] = rested.splice(Math.floor(roll * Math.ceil(rested.length / 2)), 1)
  rested.push(take)
  return take
}

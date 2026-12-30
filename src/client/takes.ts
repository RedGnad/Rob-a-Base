/*
  The player's own sounds: the files each is made of, and which one plays next.

  A gesture made every second sounds like a machine when the same file answers each time. The
  frequent ones have several takes of the same gesture, made from real recordings
  (tools/sounds/real), and those that carry no tune also stray a little in pitch.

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
  'reveal-secret': { files: 1, drift: 0 }
} as const

/** Still computed, one file each: `<name>.wav`. */
export const COMPUTED = [
  'alerte-vol', 'back', 'bell', 'belt', 'deliver', 'draw', 'hitmark', 'holster', 'hum', 'knock', 'lift',
  'mutation', 'prestige', 'put', 'rescue', 'reward', 'seal', 'secured', 'till', 'zap'
] as const

type Recorded = keyof typeof TAKES
export type OwnSound = Recorded | (typeof COMPUTED)[number]

export const OWN_SOUNDS: OwnSound[] = [...(Object.keys(TAKES) as Recorded[]), ...COMPUTED]

function isRecorded(name: OwnSound): name is Recorded { return name in TAKES }

export function filesOf(name: OwnSound): string[] {
  if (!isRecorded(name)) return [`assets/sounds/${name}.wav`]
  return Array.from({ length: TAKES[name].files }, (_, i) => `assets/sounds/${name}-${i + 1}.ogg`)
}

/** The pitch of one play, for `roll` between 0 and 1. */
export function pitchOf(name: OwnSound, roll: number): number {
  return isRecorded(name) ? 1 + (roll * 2 - 1) * TAKES[name].drift : 1
}

/**
 * The next take: one at random among the half that has rested longest. `rested` holds the takes in
 * the order they were last heard, oldest first, and is updated.
 *
 * So no take follows itself, and none is asked again while it may still be sounding: the desktop
 * client leaves a source that is playing where it is instead of starting it over
 * (unity-explorer, `UpdateAudioSourceSystem.cs`, `HandleSDKChanges`, read 30 Dec 2026).
 */
export function nextTake(rested: number[], roll: number): number {
  const [take] = rested.splice(Math.floor(roll * Math.ceil(rested.length / 2)), 1)
  rested.push(take)
  return take
}

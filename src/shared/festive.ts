/*
  The festive dressing, OFF until the campaign is confirmed (founder, 1 Dec 2026: built in local, on
  top of the V1 and never in its way). One switch: snow on the ground, a garland along the rampart,
  snow in the air between rushes, a ribbon on every crate. No rule, no price and no odds depend on it.
*/
export const FESTIVE: boolean = true
/** The resting ground under snow. */
export const SNOW_GROUND = '#f4f8ff'

/*
  The festive mission (founder, 1 Dec 2026, « ok » on the count): a theft counts when the piece
  stands on the thief's own shelf, and ten of them from three different bases at least earn the
  hat. The first player to finish keeps their name on the records board, under TOP THIEVES.
  The season marks whose count and whose first place this is: a new mark starts both again.

  Its own switch. The dressing went online first on 3 Dec 2026, the founder's word that day being
  for the visuals; asked the same evening whether the mission should follow, he said yes. With the
  switch off nothing is counted, no hat is given or worn, and the records board keeps its usual face.
*/
export const FESTIVE_MISSION: boolean = true
export const FESTIVE_THEFTS = 10
export const FESTIVE_BASES = 3
export const FESTIVE_SEASON = '2026'
/**
 * The hat: a file of the scene worn through an AvatarShape (tools/wearables/build-festive-hat.py).
 * Its name ends in _hat.glb, which is what makes it a hat for the client.
 */
export const FESTIVE_HAT = 'assets/wearables/festive-hat/festive_hat.glb'
/** The same hat with no skeleton, for the phone client, which wears no file of the scene (client/festive-hat.ts). */
export const FESTIVE_HAT_PLAIN = 'assets/Models/festive-hat.glb'

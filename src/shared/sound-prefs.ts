/**
 * Whether the music is off for a player, from what their profile holds.
 *
 * The music got its own switch after the effects had theirs. Until a player touches one of the two,
 * it follows the choice they had made for all the sounds there were: someone who had muted the game
 * must not come back to a tune.
 */
export function musicOffFor(musicOff: boolean | undefined, sfxOff: boolean | undefined): boolean {
  return musicOff ?? sfxOff === true
}

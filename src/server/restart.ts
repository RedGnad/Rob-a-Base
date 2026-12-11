import { room } from '../shared/messages'
import { isOwner } from '../shared/owner'
import { log } from './log'
import { hasProfile, displayName, coinsOf, forgetAccount } from './plots'
import { forcerLacher } from './carry'
import { isPrying, arrivalAgain } from './theft'
import { depart } from './onboarding'

/*
  RESTART FROM ZERO, for the founder's account only (shared/owner.ts).

  The founder wants to play the onboarding again as a newcomer (11 Dec 2026). The account
  is erased whole: its base leaves the field, its profile and both stored records go, and it
  arrives again through the same arrival a newcomer gets (server.ts), welcome crate, step 1 of 7
  and all. The client asked twice, in the TRAVEL tab and on a card that names what goes; the
  server still checks the address itself, since a message can come from anyone.

  A piece in hand goes home first, the way a disconnection sends it: a stolen one to its owner,
  the player's own to the base that is about to go. A theft still prying is refused, rather than
  cut half way under another player's eyes.
*/
export function startRestart(arriveAgain: (address: string) => void): void {
  room.onMessage('restartAccount', (d, ctx) => {
    const a = ctx?.from?.toLowerCase()
    if (!a || d?.confirm !== true) return
    if (!isOwner(a)) {
      log(`restart refused: ${displayName(a)} is not the owner's account`)
      void room.send('accountRestarted', { ok: false, reason: 'NOT AVAILABLE' }, { to: [a] })
      return
    }
    if (!hasProfile(a)) return
    if (isPrying(a)) {
      void room.send('accountRestarted', { ok: false, reason: 'FINISH OR CANCEL YOUR THEFT FIRST' }, { to: [a] })
      return
    }
    const name = displayName(a)
    const coins = coinsOf(a)
    forcerLacher(a, 'account restarted')
    depart(a)
    arrivalAgain(a)
    forgetAccount(a)
    arriveAgain(a)
    void room.send('accountRestarted', { ok: true, reason: '' }, { to: [a] })
    // One line, so the next playtest reads every replayed onboarding from its very start.
    log(`restart: ${name} erased their account (${coins} coins) and arrives again as new`)
  })
}

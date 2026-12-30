import { engine } from '@dcl/sdk/ecs'
import { getExplorerInformation } from '~system/Runtime'
import { room } from '../shared/messages'
import { theftView } from './theft'

/*
  TEMPORARY, to decide on translations with a figure instead of a guess (founder, 29 Dec 2026: « bon
  je ne sais pas si c'est pertinent maintenant ou pas »).

  The phone app gives a scene the language the device is set to (`systemLocale`, godot-explorer,
  `Runtime.js`, read 30 Dec 2026); the desktop client gives none. It is said once, on a first visit,
  and the server writes it with no name (server/phone-language.ts). Nothing is stored.
*/
export function setupPhoneLanguage(): void {
  let tag = ''
  void getExplorerInformation({})
    .then((r) => { tag = r.configurations['systemLocale'] ?? '' })
    .catch(() => {})
  function once(): void {
    // The first wallet means the server has read the profile, so it knows a first visit from another.
    if (tag === '' || !theftView.walletRecu) return
    engine.removeSystem(once)
    void room.send('phoneLanguage', { tag })
  }
  engine.addSystem(once)
}

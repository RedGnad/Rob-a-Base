import { room } from '../shared/messages'
import { playedTime } from './plots'

/*
  TEMPORARY, with client/phone-language.ts: one log line per new player on a phone, the language and
  nothing about who. Written to the server's console only, like the frame rates: `log` would also
  show it in every client's debug console. A tag that does not look like one is dropped, so the log
  takes no free text from a client.
*/
const TAG = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,3}$/

export function startPhoneLanguage(): void {
  const heard = new Set<string>()
  room.onMessage('phoneLanguage', (d, ctx) => {
    const a = ctx?.from?.toLowerCase()
    if (!a || heard.has(a)) return
    heard.add(a)
    const tag = String(d?.tag ?? '').replace(/_/g, '-')
    if (playedTime(a) > 0 || !TAG.test(tag)) return
    console.log(`[SERVER] first visit on a phone set to ${tag}`)
  })
}

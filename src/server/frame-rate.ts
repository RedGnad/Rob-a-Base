import { room } from '../shared/messages'
import { presents, displayName } from './plots'

/*
  TEMPORARY, for the V1 playtest: the frame rate each client measured (client/frame-rate.ts), one
  log line per player and minute, with the number of players present at that moment. Written to
  the server's console only: the platform keeps it with the other server logs, and the clients'
  own debug consoles are not filled with it.

  Minute 1 includes the loading of the scene: read it apart.
*/
const MIN_GAP_MS = 50_000

export function startFrameRate(): void {
  const last = new Map<string, number>()
  room.onMessage('frameRate', (d, ctx) => {
    const a = ctx?.from?.toLowerCase()
    if (!a || typeof d?.average !== 'number' || !Number.isFinite(d.average)) return
    const now = Date.now()
    if (now - (last.get(a) ?? 0) < MIN_GAP_MS) return
    last.set(a, now)
    const worst = Number.isFinite(d.worst) ? d.worst.toFixed(1) : '?'
    console.log(`[SERVER] fps: ${displayName(a)} ${d.phone === true ? 'phone' : 'desktop'} build ${d.build} minute ${d.minute}: average ${d.average.toFixed(1)}, worst 5 s ${worst}, ${presents().size} players here`)
  })
}

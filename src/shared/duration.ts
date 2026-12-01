/** "45 min", "2 h 51": a length of absence, as a shop row or a sentence says it. */
export function spokenDuration(seconds: number): string {
  const m = Math.round(seconds / 60)
  if (m < 60) return `${Math.max(1, m)} min`
  return m % 60 === 0 ? `${m / 60} h` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`
}

/** "45s", "12m", "7h 59m": a duration as short as a refusal line or a toast wants it (server and client alike). */
export function shortDuration(ms: number): string {
  const s = Math.max(1, Math.ceil(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.ceil(s / 60)
  if (m < 60) return `${m}m`
  return `${Math.floor(m / 60)}h ${m % 60}m`
}

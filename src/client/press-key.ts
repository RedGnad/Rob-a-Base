/**
 * What a press belongs to: the control's word and width, and its row when several rows carry the same word.
 *
 * The press is remembered under this key for the few frames it shows. Without the row, one BUY of the
 * shop lit every BUY on screen (playtest, 22 Dec 2026).
 */
export function pressKey(word: string, width: number, row?: string): string {
  return row === undefined ? `${word}|${width}` : `${word}|${width}|${row}`
}

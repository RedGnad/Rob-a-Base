/*
  The tutorial's steps, in order, shared by the server and the client.

  The server stores a player's progress as an index into this list and the client draws the
  step at that index, so the two lists were two copies that had to agree by hand: they did
  not (the server's third step was named "Collect your coins" while the client's was "Shelve
  your piece"). One list here, and both sides name a step by its id, never by its number.

  The collect step sits between shelve and buy (design page 1, approved 17 Nov 2026): the
  first loop was place, open, shelve, collect, buy, steal.

  Place left the list on 11 Dec 2026 (founder: "poser sa base soi meme est bien, c'est avoir la
  quete d'onboarding pour ca qui est pas bon"). Its card came right after the welcome card, one
  card too many. The player still builds the base by hand, guided as before: the square, BUILD
  HERE, the beacon, the head arrow, the hand on the button (client/tutorial.ts,
  `placingFirstBase`). The first step, Open your box, waits for the base to stand.

  Lock comes last (V1 scope, founder, 1 Dec 2026): no step taught a defence, and the free lock
  was only ever found by walking into its post. A player who has just taken something from a
  neighbour, or given them something, knows what a neighbour can do; the next step is their own
  door. A player who has already pressed it skips the step (server/onboarding.ts).
*/
export const TUTORIAL_STEPS = ['open', 'shelve', 'collect', 'buy', 'steal', 'lock'] as const
export type TutorialStep = typeof TUTORIAL_STEPS[number]

export function stepIndex(step: TutorialStep): number {
  return TUTORIAL_STEPS.indexOf(step)
}

/** The step at this index, or null once the tutorial is finished. */
export function stepAt(index: number): TutorialStep | null {
  return TUTORIAL_STEPS[index] ?? null
}

/*
  Stored progress is tagged with the version of this list it was counted against. Version 1
  had five steps, without collect: a stored index of 3 or more meant buy, steal or done, and
  moves up by one under version 2. Version 2 had no lock: an index past its last step meant
  done, and moves up by one under version 3, so a finished player stays finished. Version 3 began
  with place: every stored index moves down by one under version 4, and an index of 0, a player who
  had not built yet, stays 0, now Open your box, reached once the base stands.
*/
export const TUTORIAL_VERSION = 4

/*
  The welcome card has a version too. A player is shown the card once per version: the profile
  keeps the last one seen. Version 1 is every card before 4 Dec 2026 (a profile that only says
  "welcomed" saw that one); version 2 is the card of four pictures. The founder, that day: those
  who had seen the old card had not seen the new one, so everybody sees it once, newcomers as
  before, then never again. Raise the number when a new card should be shown to everybody once.
*/
export const WELCOME_VERSION = 2

/*
  The first box off the belt costs 800 (founder, 20 Nov 2026).

  Until the Buy step is done, a Basic Box is 800 for that player and its list price (2,018) for
  everyone else. With the worst first roll a new account can get, an Uncommon at 7 a second, the
  first purchase comes after about two minutes instead of nearly five. The price is the player's
  own: their client writes it on the crates of the belt, the server charges it.

  ONE box: the first purchase uses it up, whatever step the player is on, and every box after
  it is at its list price (founder, the same day). `firstBox` is the account's flag, kept on
  the server and sent with the tutorial step. An outbid is still computed on the list price
  (server/convoy.ts), or a newcomer's first box would be the cheapest thing on the street to
  take from them.
*/
export const FIRST_BOX_PRICE = 800
/** The Basic Box, by its id in the crate table. */
export const FIRST_BOX_CRATE = 0
export function beltPriceFor(crateId: number, listPrice: number, tutorialStep: number, firstBox: boolean): number {
  if (!firstBox || crateId !== FIRST_BOX_CRATE || tutorialStep > stepIndex('buy')) return listPrice
  return Math.min(listPrice, FIRST_BOX_PRICE)
}

/*
  Every step done pays, the moment it is done (founder, 9 Dec 2026, after the playtest of that day).

  Testers asked for "coins and dopamine at each success", and for no wait before the first box
  they buy. The log of that playtest showed the wait: the Basic Box costs 800 for a newcomer and
  their first collect brought about thirty coins, so between the Collect step and the Buy step
  one player waited 98 s and another 5 min. So the Collect step pays exactly the first box, and
  the player walks to the belt with it in hand. The other amounts are small next to the economy
  (the second storey is 200,000): 3,600 in all since the place step left (11 Dec 2026), about
  two Basic Boxes, paid once per account because a step is only ever done once.
*/
/*
  One step outside the list: fuse three of a kind (founder, 10 Dec 2026).

  In the playtest nobody touched the fuser before the founder named it ("tres manquable",
  "considere comme du decor"). It is taught the way the others are, a card, the beacon and the
  hand, a reward, but only when it applies: after the last step, the first time the player owns
  three of one rarity and can pay to fuse them. It ends on the player's first fusion; a fusion
  made during the steps ends it unpaid, the way a lock found alone skips the lock step.
*/
export const FUSE_STEP = 'fuse'
export const FUSE_STEP_REWARD = 1000

/*
  What a super base is taught with (founder, 23 Dec 2026: « il faut rajouter une quete d'onboarding
  et une fenetre d'onboarding pour cette nouvelle etape, quand un user a débloqué la super base »;
  mock-up approved the same day).

  A card of four pictures, shown once after the fold (client/super-welcome.tsx), raised like the
  title card's when it should be shown to every owner again. Then one step outside the list, as
  the fuse step is: get a first Eclipse, from its box or from six Secrets. It is paid when the
  first Eclipse reaches the shelves of a super base. A fixed sum means nothing at that level (the
  steps pay hundreds, a super base earns millions a second), so it pays ten minutes of what the
  base earns at that moment.
*/
export const SUPER_WELCOME_VERSION = 1
export const ECLIPSE_STEP = 'eclipse'
export const ECLIPSE_STEP_INCOME_S = 600

export const STEP_REWARDS: Readonly<Record<TutorialStep, number>> = {
  open: 100,
  shelve: 200,
  collect: FIRST_BOX_PRICE,
  buy: 500,
  steal: 1000,
  lock: 1000
}

/*
  A newcomer's first theft, before its step comes up (founder, 29 Dec 2026: « je suis ta reco »).

  The Steal step is the fifth of six, and its arrow leads to a base with no turret on the ground
  floor. The server log of 17 to 29 Dec 2026 says what that arrow is worth. Of the newcomers whose
  first theft came at that step, ten took the piece and four met a turret; of those who tried
  earlier, with no arrow, one took a piece and eight met a turret. One of the twelve stopped by a
  turret came back another day, against five of the eleven who took something.

  So a turret that stops a newcomer before that step brings the step forward (client/early-theft.ts):
  the same chip, the same arrow and the same beacon lead to an open base. And a theft or a gift
  counts as the step whenever it is made, paid once: until then one made early had to be made again.
  Nothing new on screen, and no sign on the guarded floor, turned down on 17 Dec 2026
  (client/plots.ts, `easyRaidBase`).
*/

/**
 * How long the step stays brought forward after the last shot. Nine of the fourteen newcomers who
 * did the Steal step in that log had done it within 94 seconds of reaching it.
 */
export const EARLY_THEFT_MS = 120_000

/** The Steal step is still ahead of a player who stands at this index. */
export function stealAhead(index: number): boolean {
  return index < stepIndex('steal')
}

/** `until`: when the step goes back to its turn, 0 when nothing brought it forward. `from`: the step the player stood on when the turret fired. */
export type EarlyTheft = { until: number; from: number }

/** The step goes back to its turn for good: its time is up, or the player went on with their own step. */
export function earlyTheftOver(early: EarlyTheft, now: number, index: number): boolean {
  return early.until > 0 && (now >= early.until || index !== early.from)
}

/**
 * The Steal step shows ahead of its turn. Only with a base to bring the piece to, with empty hands,
 * and while there is an open base to lead to: without one the arrow would point at another turret.
 */
export function earlyTheftShown(early: EarlyTheft, now: number, index: number, hasBase: boolean, handsFull: boolean, openBase: boolean): boolean {
  return early.until > now && index === early.from && stealAhead(index) && hasBase && !handsFull && openBase
}

/**
 * What doing `step` means for a player who stands at `at`: whether it counts and is paid, whether it
 * came ahead of its turn, and where they stand next, past the steps already done out of order.
 * `stole`: a theft or a gift was already made early. `locked`: the lock was already found alone.
 */
export function afterStep(at: number, step: TutorialStep, stole: boolean, locked: boolean): { counts: boolean; early: boolean; next: number } {
  const early = step === 'steal' && stealAhead(at)
  const counts = early ? !stole : at === stepIndex(step)
  if (!counts) return { counts, early, next: at }
  let next = early ? at : at + 1
  while ((TUTORIAL_STEPS[next] === 'steal' && stole) || (TUTORIAL_STEPS[next] === 'lock' && locked)) next++
  return { counts, early, next }
}

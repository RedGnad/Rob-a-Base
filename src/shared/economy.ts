/**
 * Every economic constant lives here.
 *
 * Shape taken from the idle/tycoon genre rather than picked by hand: production grows
 * ~x6.6 per tier while cost grows ~x13, so the cost-per-income ratio DOUBLES at each
 * step. A flat ratio makes all tiers equivalent and turns every absolute price trivial
 * two tiers later. Prestige uses a cube root of lifetime earnings, so returns diminish
 * by construction.
 */
export const PRODUCTION_PER_RARITY = [1, 7, 44, 287, 1897, 12523, 82654, 545531] as const
/** Selling an item pays this many seconds of its own income. Both sides price from it. */
export const RESELL_SECONDS = 30

/**
 * Derived: expected output x target payback, where payback doubles per tier.
 *
 * Rederived from the tables themselves on 25 Aug, because the previous figures did not do
 * what this comment says. Measured against `CRATE_WEIGHTS` and `MUTATIONS`, a Basic crate
 * paid for itself in ten seconds against a stated sixty, and every price was between 2.4 and
 * 5.9 times too low. The factor that had gone missing is the mutation multiplier: a third of
 * items carry one, worth x1.4921 on average, and the old derivation priced the crate as if
 * none did.
 *
 * The distortion also shrank with tier, 5.9 down to 2.4, which flattened the curve this file
 * exists to create: the early game was a firehose and the late game was not. Second-by-second
 * simulation of the old numbers had six slots full in twenty-four seconds, before a new
 * player can read what a crate is.
 *
 * The scale is the genre's, and deliberately not the event's.
 *
 * There was a version of this file tuned so a three-minute visitor would reach the upper
 * floors. That is the wrong thing to optimise: it buys a demo by flattening the game into
 * something finished in half an hour. What a short visit has to show is the LOOP, not the
 * ladder. Simulated at these prices, a first-time player buys their first crate at one
 * minute and has all six slots full at 2.3, so three minutes shows the whole cycle five
 * times over, and theft is available from the first second because it is gated by nothing.
 * The ladder stays where it belongs: second floor at 24 minutes, third at 1.3 hours.
 */
export const CRATE_PRICE = [2018, 34848, 660529, 11785149, 179901757, 2196893933] as const
/**
 * The Eclipse Box's payback, by the same rule two steps past the Mythic's 61,440 s, four times a
 * step (bench of 23 Dec 2026): what it yields a second, times this, is its price, 874 B with
 * the tables of that day.
 * The price is not what paces it, a super base earns that in minutes; its rarity on the belt is.
 */
export const ECLIPSE_BOX_PAYBACK_S = 983_040

/*
  Payback QUADRUPLES a tier, from 27 Aug evening. It doubled, and a greedy player simulated
  second by second (tools/economy/sim.js) went Basic to Epic in 1.3 hours and to Mythic in a
  day and a half: each tier multiplies income by 6.6 and cost only a few minutes of the
  previous tier's income, so the rarity ladder was a firehose feeding the prestige ladder. At
  x4 the same player buys their first Epic crate at 7 hours, Legendary at a day, Mythic at
  five days, with the belt's rarity of those crates on top.
*/
export const CRATE_PAYBACK_S = [60, 240, 960, 3840, 15360, 61440] as const

/** How long a fusion should take to pay for itself, in seconds of the income it creates. */
export const FUSION_HORIZON_S = 480
/*
  And the horizon LENGTHENS by rung, which is what stops the fuser being a button.

  The price already scaled with the rarity in coins (4k at the first rung, 46M at the last),
  but the payback was a flat eight minutes at every rung: the same deal every time, so the
  act was never a decision and the machine read as spammable (owner, 5 Sep). Economy design
  is consistent here (Schreiber's `Game Balance`, and the merge and idle games this borrows
  from): a sink must grow FASTER than the income it feeds, or it stops gating anything, which
  is the same failure our own crates hit on 27 Aug ("nothing costs anything any more").

  A third more time per rung: 8 minutes at Common to Uncommon, 36 at Mythic to Secret. The
  early loop, the one a newcomer and a judge see, is untouched; the top of the ladder becomes
  a choice between one Secret and everything else that money could buy.
*/
export const FUSION_HORIZON_PER_RUNG = 1.35

/**
 * What a fusion costs, priced on the NET income it is actually expected to create.
 *
 * Two earlier versions were wrong in the same way, and the second is worth spelling out.
 * Version one multiplied the created income by that tier's crate payback; since both grow
 * about 6.5x per tier, the price grew 42x per tier while the item's value grew 6.5x, so
 * reaching a Secret cost 1385 times the crates that fed it. Version two fixed that with a
 * fixed horizon, and was still wrong, because it priced everything off PRODUCTION_PER_RARITY,
 * the BASE table, while real income is that base multiplied by the item's mutation (up to
 * 10x) and the owner's prestige (2x, 4x...). Measured on a real save: a Mythic worth 500k a
 * second against a 3.28M price, a payback of six and a half seconds instead of eight minutes
 * (owner, 3 Sep).
 *
 * So the price now takes the three things that actually decide the value:
 *   - `inputIncome`, the real base income of the three pieces being consumed, mutations
 *     included, which is known exactly at the moment of the fusion;
 *   - `expectedMut`, the expected mutation multiplier of the OUTPUT, from the same weights the
 *     roll itself uses, pushes from the inputs included;
 *   - `incomeMult`, the owner's prestige multiplier.
 *
 * A fusion that would LOSE income still costs a floor of a quarter of the output. Melting
 * three Divine Legendaries into one plain Mythic really is a downgrade on paper, but what the
 * player is buying there is a REROLL of the mutation with the odds pushed by what they fed in,
 * and a free reroll on the best pieces in the game is the exploit that pure net pricing opens.
 */
export function fusionCost(rarity: number, inputIncome: number, expectedMut: number, incomeMult: number): number {
  const r = Math.max(0, Math.min(rarity, PRODUCTION_PER_RARITY.length - 2))
  const out = PRODUCTION_PER_RARITY[r + 1] * Math.max(1, expectedMut)
  /*
    A floor of a quarter of the output, because pure net pricing hits zero and that is a hole.

    Feeding three heavily mutated pieces is a net LOSS of income, so the net price falls to
    nothing, which sounds fair until you notice what it buys: a free reroll of the mutation on
    your best pieces, with the odds pushed by the very mutations you fed in. The floor keeps
    that trade priced while leaving a genuine upgrade cheaper than a reroll.
  */
  const net = Math.max(out - inputIncome, out * 0.25)
  return Math.round(net * Math.max(1, incomeMult) * FUSION_HORIZON_S * Math.pow(FUSION_HORIZON_PER_RUNG, r))
}
/*
  Two rungs above Epic, added 27 Aug because the ladder stopped where the money started.

  A tester a few days in, at multiplier five with 700M in hand: "nothing costs anything any
  more". The belt's top crate was Epic at 1.47M, which is the reference's conveyor stopping
  at its third tier of seven; theirs runs to the top of the rarity table with prices in the
  trillions, and the expensive item passing by IS the thing a rich player is saving for.
  Same rule as the four below, expected yield times a payback that doubles again: the
  Legendary crate (11713/s) pays back in sixteen minutes, the Mythic crate
  (35758/s) in thirty-two. Both are rare on the belt and both are announced.
*/

/**
 * Floors grow geometrically, and the RATE is the whole ladder. It was set too high.
 *
 * There were three floors at fixed prices, the third reachable in about eighty minutes. For
 * the one purchase that visibly makes the building taller, an hour is nothing: a tycoon's
 * third storey should be the reward for several days. A geometric price is the right answer
 * and it is what the genre does. Four was the wrong number for it.
 *
 * The old comment here claimed four times the last is "what makes the ladder endless". It is
 * the opposite, and the simulation printed right below it was already saying so: 1.1 hours,
 * 3.4, 9.2, 27, 83, 271, 916 for floors two through eight. Those times multiply by about
 * 3.3 each rung, and that ratio tends to the growth rate itself, because cost rises like
 * `g^n` while income rises like `n`. Extending it: floor 12 costs 4^10 times floor 2, which
 * from a measured 1.1 hours is a hundred and thirty-one YEARS. Floors nine through twelve
 * were ornaments nobody could reach, and raising `MAX_FLOORS` would only have added more.
 *
 * Cookie Clicker charges 1.15 per building bought, stated as a formula on its own wiki and
 * checked against its two published rules of thumb (a doubling every 5 purchases, 1.15^5 =
 * 2.01; a thousandfold every 50, 1.15^50 = 1083). Its unit of production is one building.
 * Ours is one SLOT, and a floor grants six of them, so the honest translation of that rate
 * to our unit is 1.15^6. At that rate the same floor 12 lands at about 200 days, which is
 * the months-long climb this file says it wants, and the twelve floors we already have are
 * enough ladder to hold it. The cap was never the binding constraint; the rate was.
 *
 * It stays the safe purchase against prestige, which multiplies income but takes the loot.
 * And it is not free of risk here the way it is in the games this genre came from: every
 * slot is on show, distance to a base is measured at ground level, so building tall makes a
 * bigger target rather than a safer one. If anything that argues for a gentler curve than
 * the genre's, not a steeper one.
 */
export const FLOOR_BASE_PRICE = 800_000
/**
 * The first storey a player ever buys, priced apart from the ladder (V1 scope, founder, 1 Dec 2026).
 *
 * The V1 scope asks for a first meaningful upgrade within an initial session. At the ladder's own
 * 800,000 a player who fills the ground floor and then saves got there in 32 minutes (median of
 * 6,000 simulated accounts, no theft, gift, rush or crowd), against a typical session of 15. At
 * 200,000 the same player gets there in 14. Only this storey moves: from the third one up the
 * ladder still starts at `FLOOR_BASE_PRICE`.
 */
export const FIRST_FLOOR_PRICE = 200_000
/** 1.15 per unit of production, the genre's rate, times the six slots a floor grants. */
export const FLOOR_PRICE_GROWTH = Math.pow(1.15, 6)

/** Cost of reaching `targetFloor`, which is 2 or more. */
export function floorCost(targetFloor: number): number {
  if (targetFloor <= 1) return 0
  if (targetFloor === 2) return FIRST_FLOOR_PRICE
  return Math.round(FLOOR_BASE_PRICE * Math.pow(FLOOR_PRICE_GROWTH, targetFloor - 2))
}

/**
 * Prestige 1 lands at about thirty-one minutes of real play, simulated rather than assumed.
 *
 * Every earlier value here was calibrated against a guess at the player's income: 75 000
 * against an assumed 42/s, then 430 000 against a measured 288/s but with the crate prices
 * that turned out to be six times too low. The number is now the outcome of a second-by-
 * second run of the whole loop under the prices above, swept across candidates and read off
 * the milestones it produces.
 *
 * A price paid in coins held, not a lifetime total reached. The cost then multiplies by
 * `PRESTIGE_GROWTH` a rung (see `prestigeCost`); the cube it replaced read "106 hours for
 * the sixth tier" against a base that never held an Epic or a multiplier, and was measured
 * wrong on 27 Aug. A tycoon is a thing somebody can still be playing in three months, and a
 * threshold picked so a visitor reaches the top of it in an afternoon would have thrown that
 * away.
 */
export const PRESTIGE_THRESHOLD = 10_000_000

/*
  What tier `n` costs, in coins the player must have in hand.

  It was called `lifetimeForPrestige` and it is spent straight out of `p.coins`, so the name
  described a model the code does not implement. Its twin `prestigeFor(cumul)`, which derived
  a tier from lifetime earnings, sat right here implementing the other model and was called by
  nothing: two contradictory economies in nine lines, around real money. One survives.
*/
/**
 * Geometric, four times the last rung, and the reason is a measurement.
 *
 * The cube was calibrated against a base of Basic-crate items at multiplier one. Measured on
 * 27 Aug against what a base actually holds after a few days, the ladder was finished: a
 * tester at multiplier five with 700M and "nothing costs anything any more". Simulated with
 * the real tables, six Epic-crate slots earn 18K/s before prestige, and income is multiplied
 * by the tier: under the cube, tier 6 came 1.4 hours after tier 5, tier 10 two hours later,
 * and the ratio between rungs tends to one. A polynomial price against an income that is
 * itself multiplied every rung is a ladder that flattens exactly when it should steepen.
 *
 * The reference's rebirth cash goes $500K, 1.5M, 12.5M, 35M, 100M, 350M, 1B, 5B, 12.5B, 125B
 * ... 30Qa: times 3.35 a rung on average, never under times two.
 *
 * Four from 2.5M was the first correction and it was measured wrong too: it looked at a
 * standing base, not at a player who keeps buying. The greedy player in tools/economy/sim.js
 * reached prestige 5 in 1.7 hours and 10 in a day and a half under it, and the tester did
 * the same in an evening. Ten million then six a rung, with the purse reset to one percent
 * at each prestige and floors gated by prestige: P1 10M, P2 60M, P3 360M, P4 2.2B, P5 13B,
 * P7 467B, P10 101T. The same greedy player, a lower bound on a real one: P1 at 1.4 h, P3 at
 * 4.8 h, P5 at 13 h, P7 at 2 days, P10 past a month; floor 5 at 5 h, floor 8 at a day. Tier
 * 30 is not meant to be reached; it is meant to exist.
 */
export const PRESTIGE_GROWTH = 6
/**
 * What prestige leaves in the purse: the reference's rebirth "takes most of your money" and
 * hands back a cash bonus ($5K after a $500K rebirth, $50K after $35M: about one percent).
 * Without this the tester's coins compounded across prestiges and the ladder was walked in
 * an evening.
 */
export const PRESTIGE_CASH_SHARE = 0.01
/**
 * Floors are gated by prestige as well as priced: floor n opens at prestige n - 2. The
 * reference grows capacity through rebirth (one slot a rebirth, the second floor at R2, the
 * third at R10); ours sold twelve floors for cash alone, and a base at seventy-two slots was
 * a x12 on income bought in an afternoon (tester, 27 Aug: "I chained floors 2, 3, 4 and on").
 */
export const FLOOR_PRESTIGE_GATE = 2
/*
  The super base: what prestige 11 and up buys (founder, 23 Dec 2026, « go pour la superbase »,
  then « fait tout en autonomie et deploy »).

  Prestiges 1 to 10 are unchanged. At 11 the tower folds into a super base of one storey whose
  pieces earn twelve times; each prestige after it gives one storey back, up to the twelve of
  a full tower at 22, where the ladder ends. From 11 the income multiplier doubles a rung, and
  the price doubles a rung AND follows the storey given back (13 is four times 12, 14 three
  times 13, ... 22 is 2.2 times 21), which is the LEVEL price: the one that would make every
  rung take the same time as the tower's last, as storeys return.

  The price asked is that level price times `SUPER_RAMP` (founder, 24 Dec 2026: « ca deviens
  trop dur de monter les etages pour une superbase […] Meme si il faut bien que ca reste long
  pour en avoir 10 », then « oui pour la rampe »). Level, the second storey was as far away as
  the twelfth: with a full base of plain Eclipses, an hour of play a day and six silos, fifteen
  days a rung, a hundred with plain Secrets. On the ramp the second storey comes in a tenth of
  that and each rung takes about a third longer than the one before, to 1.9 times at the
  twelfth: 1.5 days, 2, 2.7, 3.7 ... 29, and 109 days in all against 168. Two things follow:
  12 costs 40.3 T, less than the 201.6 T of 11, the one place the price goes down; and 22
  costs 8.63 Qi: the last step is 1.9 and not 2 because coins stopped at 9 Qi when it was set.
*/
export const SUPER_BASE_PRESTIGE = 11
/** The pieces standing in a super base earn this many times what they earn in a tower. */
export const SUPER_ITEM_MULT = 12
/**
 * Where coins stop. It was 9e18, under what a 64-bit whole number holds (9.22 Qi), because every
 * amount travelled as `Schemas.Int64`; the founder asked for a ladder with no ceiling, for what
 * may come after the super base (25 Dec 2026: « Comment on pourrait faire pour avoir une
 * progression infini ? Peut-etre qu'ensuite on fera une ultrabase »). Amounts travel as
 * `Schemas.Double` now, which holds 1.8e308. The cap stays well under that so no sum or product
 * of two amounts can reach Infinity, which a save would write as `null`.
 *
 * A double keeps fifteen exact digits: past 9 Qa a purse no longer counts single coins, which
 * no screen shows at that size.
 */
export const COINS_CAP = 1e300

/** What each super base rung asks of its level price, from prestige 12 (the second storey) to 22. */
export const SUPER_RAMP = [0.10, 0.13, 0.18, 0.24, 0.32, 0.44, 0.59, 0.79, 1.05, 1.42, 1.90] as const

/** The price that would make every rung of the super base take the time of the tower's last. */
function levelCost(n: number): number {
  if (n < SUPER_BASE_PRESTIGE) return PRESTIGE_THRESHOLD * Math.pow(PRESTIGE_GROWTH, n - 1)
  if (n <= SUPER_BASE_PRESTIGE + 1) return 2 * levelCost(n - 1)
  // Twice the last rung, times the storeys the last rung holds over those of the one before.
  const held = n - SUPER_BASE_PRESTIGE, before = held - 1
  return levelCost(n - 1) * 2 * held / before
}

export function prestigeCost(n: number): number {
  if (n <= 0) return 0
  if (n <= SUPER_BASE_PRESTIGE) return Math.round(levelCost(n))
  return Math.round(levelCost(n) * SUPER_RAMP[Math.min(n - SUPER_BASE_PRESTIGE - 1, SUPER_RAMP.length - 1)])
}

export function prestigeMultiplier(n: number): number {
  if (n < SUPER_BASE_PRESTIGE) return 1 + Math.max(0, n)
  return SUPER_BASE_PRESTIGE * Math.pow(2, n - SUPER_BASE_PRESTIGE + 1)
}

/** The storeys a super base stands at for its owner's prestige: one at 11, twelve at 22. */
export function superStoreys(prestige: number): number {
  return Math.max(1, Math.min(12, prestige - SUPER_BASE_PRESTIGE + 1))
}

/**
 * What a base multiplies its pieces' output by. A super base adds its own twelve on top of the
 * prestige. One base is neither: a player who reached 11 before the super base existed keeps
 * the tower and the multiplier of then, 1 + prestige, until the next prestige folds it (the
 * founder's decision for Roustan, 23 Dec 2026).
 */
export function baseMultiplier(prestige: number, superBase: boolean): number {
  if (prestige <= 0) return 1
  if (prestige >= SUPER_BASE_PRESTIGE && !superBase) return 1 + prestige
  return prestigeMultiplier(prestige) * (superBase ? SUPER_ITEM_MULT : 1)
}

/** Coins added, never past what the counter can hold. */
export function addCoins(balance: number, amount: number): number {
  return Math.min(COINS_CAP, balance + amount)
}

/**
 * The last rung: the super base back to a full twelve storeys.
 *
 * It was thirty, "high enough that nobody meets it", until a player stood at eleven (Roustan,
 * Dec 2026) and the rungs past seventeen were found to cost more coins than the counter holds.
 * The super base gives the ladder an end the player can see: twelve storeys again, at 22.
 */
export const MAX_PRESTIGE = 22

/*
  Offline earnings: a rate, a cap, and a cap that can be BOUGHT.

  The cap was 900 seconds of production, filled after 43 minutes away (900 / 0.35). Standing
  still in the world already banks 600 seconds, so a whole night away paid one and a half
  times what ten idle minutes pay and the return had no weight at all (owner, 6 Sep).

  The comment this replaces justified a production-based cap over an hour-based one by saying
  the latter "grows with production". Both do: the gain is rate x time x income either way, so
  the two shapes are identical and only the constant differed. The constant was the problem.

  The genre does not merely cap the return, it SELLS the cap, and that is the part we had
  dropped. Cookie Clicker starts at 5 % of production for one hour and carries that to 91 %
  over five days through its heavenly upgrades; Egg Inc stores one hour per silo, two silos
  free, up to thirty hours with the paid permit and maxed research. We had taken the cost of a
  cap without its benefit, which is a goal for the player who already owns everything. So the
  base is a fixed stretch of production, and each silo adds an hour.
*/
export const OFFLINE_RATE_V2 = 0.35
/*
  The base cap, in seconds of ONLINE production.

  An hour and a half of production, from one hour (founder, 1 Dec 2026): at the offline rate a base
  now earns for 4 h 17 of absence instead of 2 h 51. Simulated with one or two short sessions a day
  (prestige 5 in 11 days instead of 13); a whole night, 8 h, took it to 7 and halved the game.
*/
export const OFFLINE_CAP_PRODUCTION_S = 5400
/** What one silo adds to that cap, in seconds of production. */
export const SILO_STEP_S = 3600
export const SILO_MAX = 6
/**
 * The first silo costs six times a first floor, and the ladder then climbs at the floors'
 * rate. A floor raises production for good; a silo only converts absence, so it is priced
 * above the floor it competes with rather than beside it. Six of them reach 331M, which is
 * the same order as the floors a player owns by then.
 */
export const SILO_BASE_PRICE = 5_000_000
/** Price of the nth silo, n counted from 1. Zero past the last one. */
export function siloCost(n: number): number {
  if (n < 1 || n > SILO_MAX) return 0
  return Math.round(SILO_BASE_PRICE * Math.pow(FLOOR_PRICE_GROWTH, n - 1))
}
/** The player's cap, in seconds of production, silos included. */
export function offlineCapProductionS(silos = 0): number {
  return OFFLINE_CAP_PRODUCTION_S + Math.min(Math.max(0, Math.floor(silos)), SILO_MAX) * SILO_STEP_S
}

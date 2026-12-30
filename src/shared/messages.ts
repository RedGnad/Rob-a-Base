import { Schemas } from '@dcl/sdk/ecs'
import { registerMessages } from '@dcl/sdk/network'

/**
 * registerMessages() defines a component internally, so this module must be imported
 * statically from index.ts: it has to run before the engine seals.
 */
export const MESSAGES = {
  serverLog: Schemas.Map({ line: Schemas.String }),

  collect: Schemas.Map({}),
  // Walking into a coin that waits over one of your pieces (client/pot-coins.ts): banks the pot, like the button.
  collectTouch: Schemas.Map({}),
  collected: Schemas.Map({ gain: Schemas.Double }),
  // What a purchase took from the balance, to the buyer only (server `pay`, client/theft.ts).
  spent: Schemas.Map({ amount: Schemas.Double }),

  stealItem: Schemas.Map({ ownerId: Schemas.String, slot: Schemas.Int }),
  wallet: Schemas.Map({ floorNeedsPrestige: Schemas.Int, prestigeEats: Schemas.Double, spared: Schemas.Double, offlineGain: Schemas.Double, offlineSec: Schemas.Int, offlineAt: Schemas.Int64, offlineCapped: Schemas.Boolean, welcomed: Schemas.Boolean, superWelcomed: Schemas.Boolean, eclipseDone: Schemas.Boolean, fusedOnce: Schemas.Boolean, luckSec: Schemas.Int, luckPrice: Schemas.Double, coins: Schemas.Double, nextPrestige: Schemas.Double, prestige: Schemas.Int, minRarity: Schemas.Int, bestRarity: Schemas.Int, multiplier: Schemas.Int, superBase: Schemas.Boolean, income: Schemas.Double, basePosee: Schemas.Boolean, lockSec: Schemas.Int, canRecover: Schemas.Boolean, floorPrice: Schemas.Double, rechargeSec: Schemas.Int, pending: Schemas.Double, tutoEtape: Schemas.Int, sentryTier: Schemas.Int, sentries: Schemas.Int, sentryPrice: Schemas.Double, repairCharges: Schemas.Int, repairFloors: Schemas.Int, repairPrice: Schemas.Double, silos: Schemas.Int, siloPrice: Schemas.Double, offlineCapS: Schemas.Int, presents: Schemas.Int, prime: Schemas.Float }),

  claimSlot: Schemas.Map({ x: Schemas.Float, z: Schemas.Float }),
  basePositions: Schemas.Map({ xs: Schemas.Array(Schemas.Float), zs: Schemas.Array(Schemas.Float) }),

  buyBelt: Schemas.Map({ articleId: Schemas.Int }),
  beltAlert: Schemas.Map({ crateTier: Schemas.Int }),
  bought: Schemas.Map({ byName: Schemas.String, crateTier: Schemas.Int, price: Schemas.Double }),
  /** A tower folded into a super base: everyone present sees it go up in light (server/plots.ts, `foldIntoSuperBase`). */
  superBaseRisen: Schemas.Map({ name: Schemas.String, owner: Schemas.String, from: Schemas.Int, to: Schemas.Int }),

  openBox: Schemas.Map({ crateTier: Schemas.Int }),
  boxResult: Schemas.Map({ traits: Schemas.Int, crateTier: Schemas.Int, rarity: Schemas.Int, mutation: Schemas.Int, state: Schemas.String }),
  inventory: Schemas.Map({ crates: Schemas.Array(Schemas.Int) }),

  rebirth: Schemas.Map({}),
  rebirthDone: Schemas.Map({ prestige: Schemas.Int, multiplier: Schemas.Int, kept: Schemas.Array(Schemas.Int) }),


  index: Schemas.Map({ vus: Schemas.Array(Schemas.Int), skin: Schemas.Int, sfxOff: Schemas.Boolean, musicOff: Schemas.Boolean }),
  setSkin: Schemas.Map({ mutation: Schemas.Int }),
  /** The player's own settings, kept with the profile: for now, whether sound effects are off. */
  setPrefs: Schemas.Map({ sfxOff: Schemas.Boolean, musicOff: Schemas.Boolean }),
  /** The title card was seen: it never shows again for this player. */
  welcomeSeen: Schemas.Map({ seen: Schemas.Boolean }),
  /** The super base's card of four pictures has been closed (client/super-welcome.tsx). */
  superWelcomeSeen: Schemas.Map({ seen: Schemas.Boolean }),

  quests: Schemas.Map({
    ids: Schemas.Array(Schemas.Int), progres: Schemas.Array(Schemas.Int),
    cibles: Schemas.Array(Schemas.Int), pris: Schemas.Array(Schemas.Int),
    log: Schemas.Int, dayClaimed: Schemas.Boolean, dailyDispo: Schemas.Boolean, prochainJour: Schemas.Int,
    joursPris: Schemas.Array(Schemas.Int)
  }),
  claimDaily: Schemas.Map({}),
  // `firstBox`: this account's one Basic Box at 800 is still to be bought (shared/tutorial.ts).
  // `stole`: the Steal step was done ahead of its turn, so nothing brings it forward again (same file, `stealAhead`).
  tutorial: Schemas.Map({ etape: Schemas.Int, total: Schemas.Int, firstBox: Schemas.Boolean, stole: Schemas.Boolean }),
  // A step done and what it paid (shared/tutorial.ts, STEP_REWARDS); `balance` is the purse after it, so the counter needs no wallet tick to agree.
  stepReward: Schemas.Map({ step: Schemas.String, coins: Schemas.Double, balance: Schemas.Double }),
  timeGift: Schemas.Map({ crate: Schemas.Int, minutes: Schemas.Int }),

  /** client -> server: cancel the steal I started. */
  cancelSteal: Schemas.Map({}),
  /** server -> thief: steal in progress, with its remaining time. */
  stealProgress: Schemas.Map({ ownerName: Schemas.String, rarity: Schemas.Int, mutation: Schemas.Int, restantMs: Schemas.Int, totalMs: Schemas.Int }),
  /** server -> thief: the attempt ended without the item. */
  stealFailed: Schemas.Map({ reason: Schemas.String }),
  /** server -> the victim, live: someone is taking something right now. */
  beingRobbed: Schemas.Map({ byName: Schemas.String, rarity: Schemas.Int, restantMs: Schemas.Int }),
  /**
   * server -> the owner, and the shooter when it is somebody else: a robbery ended without the
   * item. `how`: 0 a shot cut it, 1 the thief gave up or left, 2 a shot knocked the piece out of
   * the thief's hands on the way. `mine`: the reader fired that shot.
   */
  robberyStopped: Schemas.Map({ byName: Schemas.String, how: Schemas.Int, stopper: Schemas.String, mine: Schemas.Boolean, rarity: Schemas.Int }),
  /** server -> the thief: the stolen piece is on their own shelf, the robbery worked. `payback`: it was a revenge. */
  stealSecured: Schemas.Map({ code: Schemas.Int64, fromName: Schemas.String, payback: Schemas.Boolean }),
  /** server -> one player: their festive mission (shared/festive.ts). `landed`: a theft has just counted. */
  festive: Schemas.Map({ thefts: Schemas.Int, bases: Schemas.Int, hat: Schemas.Boolean, landed: Schemas.Boolean }),
  /** server -> everyone: a round saved a piece. `id` the thief, `by` the shooter, where each stood, and the piece. */
  rescue: Schemas.Map({ id: Schemas.String, by: Schemas.String, code: Schemas.Int64, x: Schemas.Float, y: Schemas.Float, z: Schemas.Float, fromX: Schemas.Float, fromZ: Schemas.Float }),
  /** server -> a new player: the protection of the first minutes has ended. */
  newcomerOver: Schemas.Map({}),

  /** client -> server: I raised or lowered my weapon. */
  aim: Schemas.Map({ on: Schemas.Boolean, arme: Schemas.Int }),
  /** server -> everyone: who is holding their weapon up, so every client draws the same thing. */
  aiming: Schemas.Map({ addr: Schemas.String, on: Schemas.Boolean, arme: Schemas.Int }),

  /** client -> server: I fired at this point. The server decides who, if anyone, was hit. */
  shoot: Schemas.Map({ x: Schemas.Float, y: Schemas.Float, z: Schemas.Float }),
  /** client -> server: I swung at this point. Same shape as a shot, resolved with an arm's reach. */
  slap: Schemas.Map({ x: Schemas.Float, y: Schemas.Float, z: Schemas.Float }),
  /** server -> shooter: what the shot did. */
  shotResult: Schemas.Map({ hitName: Schemas.String, dropped: Schemas.Int, reason: Schemas.String, loot: Schemas.Double }),
  // To everyone: this player is immune to hits for `ms` (a burst of hits just ended), and a round was just stopped by it.
  immune: Schemas.Map({ id: Schemas.String, ms: Schemas.Int }),
  shotBlocked: Schemas.Map({ id: Schemas.String }),
  /** server -> the target: they were hit and lost coins on the spot. */
  wasShot: Schemas.Map({ byName: Schemas.String, lost: Schemas.Double }),
  // To everyone: the coins fly to `by` from the pile at (x, z), and only `by` hears the amount.
  pickedUp: Schemas.Map({ amount: Schemas.Double, by: Schemas.String, x: Schemas.Float, z: Schemas.Float }),
  // From the player a pile or a piece fell from: the floor under it, measured by their client.
  floorUnder: Schemas.Map({ kind: Schemas.Int, x: Schemas.Float, y: Schemas.Float, z: Schemas.Float, floor: Schemas.Float }),

  outbid: Schemas.Map({ convoyId: Schemas.Int }),
  outbidLost: Schemas.Map({ byName: Schemas.String, rembourse: Schemas.Double, crateTier: Schemas.Int }),
  outbidWon: Schemas.Map({ fromName: Schemas.String, price: Schemas.Double, crateTier: Schemas.Int }),
  outbidFeed: Schemas.Map({ byName: Schemas.String, fromName: Schemas.String, price: Schemas.Double }),
  convoyArrived: Schemas.Map({ crateTier: Schemas.Int }),
  convoyWon: Schemas.Map({ byName: Schemas.String, crateTier: Schemas.Int }),

  buySentry: Schemas.Map({ tier: Schemas.Int }),
  sentryBought: Schemas.Map({ charges: Schemas.Int, cost: Schemas.Double, floor: Schemas.Int }),
  sentryBlocked: Schemas.Map({ ownerId: Schemas.String, ownerName: Schemas.String, left: Schemas.Int, lockSec: Schemas.Int, lost: Schemas.Double, floor: Schemas.Int }),
  sentryTriggered: Schemas.Map({ byName: Schemas.String, left: Schemas.Int, taken: Schemas.Double }),
  // REPAIR ALL: every storey that still holds a charge goes back to full (shared/absence.ts, `repairNeed`).
  repairSentries: Schemas.Map({}),
  sentriesRepaired: Schemas.Map({ charges: Schemas.Int, floors: Schemas.Int, cost: Schemas.Double }),
  /** To everyone: which base's sentry fired, on which storey, at whom (their position), so every client draws the shot. */
  sentryShot: Schemas.Map({ ownerId: Schemas.String, floor: Schemas.Int, x: Schemas.Float, y: Schemas.Float, z: Schemas.Float }),
  /** The shot took that storey's last charge: the cannon bursts and the base's force field fails (shared/forced-turret.ts). Everybody sees it. */
  sentryForced: Schemas.Map({ ownerId: Schemas.String, floor: Schemas.Int }),

  /* Carry: lift one out of a base, put the one you hold into a base, or let go of it. */
  pickUp: Schemas.Map({ slot: Schemas.Int }),
  placeDown: Schemas.Map({ ownerId: Schemas.String, slot: Schemas.Int }),
  /** Put the held piece on a taken pedestal of one's own base; the piece that stood there lands in the hand. */
  swapItem: Schemas.Map({ slot: Schemas.Int }),
  dropCarried: Schemas.Map({}),
  sellCarried: Schemas.Map({}),
  /** Sell the piece on this pedestal of one's own full base, without carrying it. */
  sellShelf: Schemas.Map({ slot: Schemas.Int }),
  /** Seconds left before the play-time crate, or -1 once it has been given. */
  giftProgress: Schemas.Map({ leftS: Schemas.Int, totalS: Schemas.Int }),
  carryResult: Schemas.Map({ ok: Schemas.Boolean, reason: Schemas.String, rarity: Schemas.Int, mutation: Schemas.Int }),
  gaveItem: Schemas.Map({ toName: Schemas.String, rarity: Schemas.Int, mutation: Schemas.Int }),
  wasGifted: Schemas.Map({ byName: Schemas.String, rarity: Schemas.Int, mutation: Schemas.Int }),
  gifted: Schemas.Map({ byName: Schemas.String, toName: Schemas.String, rarity: Schemas.Int }),

  /* Gear: buy one into your pocket, put one down where you stand. */
  buyGear: Schemas.Map({ gear: Schemas.Int }),
  placeGear: Schemas.Map({ gear: Schemas.Int }),
  gearBought: Schemas.Map({ gear: Schemas.Int, held: Schemas.Int, cost: Schemas.Double }),
  gearPlaced: Schemas.Map({ gear: Schemas.Int, held: Schemas.Int }),
  /** server -> the one who stepped on it. */
  trapped: Schemas.Map({ ownerName: Schemas.String, gelMs: Schemas.Int, mine: Schemas.Boolean, ownerId: Schemas.String, banMs: Schemas.Int }),
  // A base now closed to this player alone, and for how long: their client raises its shield for them only.
  bannedFrom: Schemas.Map({ ownerId: Schemas.String, leftMs: Schemas.Int }),
  /** server -> the owner, live or deferred. */
  trapSprung: Schemas.Map({ byName: Schemas.String, saved: Schemas.Boolean }),
  /** client -> server: pull the cloak on. Server answers by writing the Cloaked component. */
  cloak: Schemas.Map({}),
  taser: Schemas.Map({ x: Schemas.Float, y: Schemas.Float, z: Schemas.Float }),
  tased: Schemas.Map({ byName: Schemas.String, gelMs: Schemas.Int }),
  buyLuck: Schemas.Map({}),
  luckBought: Schemas.Map({ cost: Schemas.Double, sec: Schemas.Int }),
  feedFusion: Schemas.Map({}),
  /** Fuse three of a rarity straight off the player's shelves, hopper first. */
  fuseFromBase: Schemas.Map({ rarity: Schemas.Int }),
  /** Empty the player's hopper back onto their shelves. */
  /** `code`: the one piece to take back out of the fuser, or -1 for everything it holds. */
  takeBackFusion: Schemas.Map({ code: Schemas.Int }),
  /** The raid boss's swipe on you: what fell on the floor (0 when the purse was empty). */
  raidSwipe: Schemas.Map({ lost: Schemas.Double }),
  /** server -> everyone: the boss rears up where it stands and slams in `ms`; the client draws the disc filling. */
  raidWindup: Schemas.Map({ x: Schemas.Float, z: Schemas.Float, ms: Schemas.Int, rage: Schemas.Boolean }),
  /** server -> each player who dealt a tenth or more (and the top dealer): their crate and their whole-percent share of the life. */
  raidWon: Schemas.Map({ crate: Schemas.Int, pct: Schemas.Int }),
  /** server -> one hitter: their own whole-percent share of the boss's life, sent when it moves. */
  raidShare: Schemas.Map({ pct: Schemas.Int }),
  raidOver: Schemas.Map({ winner: Schemas.String, slain: Schemas.Boolean }),
  /** What a rush hands to whoever is present when it opens: a crate, and the toy that gained a trait, or -1. */
  rushGift: Schemas.Map({ crateTier: Schemas.Int, code: Schemas.Int, grand: Schemas.Boolean, name: Schemas.String }),
  /**
   * server -> one player, during the Grand Rush prize (shared/grand-rush.ts): their count of different
   * bases, their place (0: not ranked), whether they can win, and whether a base has just counted.
   */
  rushScore: Schemas.Map({ bases: Schemas.Int, rank: Schemas.Int, canWin: Schemas.Boolean, gained: Schemas.Boolean }),
  /** server -> each player present when the Grand Rush ends: the winners, and their own result. */
  rushOver: Schemas.Map({
    winners: Schemas.Array(Schemas.Map({ name: Schemas.String, bases: Schemas.Int, mana: Schemas.Int })),
    bases: Schemas.Int, rank: Schemas.Int, mana: Schemas.Int, canWin: Schemas.Boolean
  }),
  /** The caller's own hopper, and the code just made out of it, or -1. */
  fusionState: Schemas.Map({ codes: Schemas.Array(Schemas.Int), made: Schemas.Int }),
  fused: Schemas.Map({ byName: Schemas.String, rarity: Schemas.Int, mutation: Schemas.Int, code: Schemas.Int }),
  /** server -> everyone near a bomb that went off, with what it did to them. */
  bombed: Schemas.Map({ ownerName: Schemas.String, dropped: Schemas.Boolean }),
  /** Pockets, sent with the wallet: how many of each gear the player holds. */
  gearHeld: Schemas.Map({ counts: Schemas.Array(Schemas.Int) }),

  claimQuest: Schemas.Map({ slot: Schemas.Int }),

  dailyReward: Schemas.Map({ log: Schemas.Int, crate: Schemas.Int }),
  questReward: Schemas.Map({ crate: Schemas.Int }),

  offlineEarnings: Schemas.Map({ gain: Schemas.Double, seconds: Schemas.Int, capped: Schemas.Boolean }),

  buyFloor: Schemas.Map({}),
  floorBought: Schemas.Map({ floors: Schemas.Int, cost: Schemas.Double }),

  /** The offline cap, bought one silo at a time (see `siloCost` in shared/economy.ts). */
  /** TEMPORARY, for the V1 playtest: a client's frame rate over the last minute (src/client/frame-rate.ts). */
  // The language a phone is set to, said once on a first visit (client/phone-language.ts). Temporary.
  phoneLanguage: Schemas.Map({ tag: Schemas.String }),
  frameRate: Schemas.Map({ average: Schemas.Float, worst: Schemas.Float, phone: Schemas.Boolean, build: Schemas.String, minute: Schemas.Int }),
  /** TEMPORARY: the interface trace, one line per received press (src/client/clics.ts). */
  uiTrace: Schemas.Map({
    lines: Schemas.String, build: Schemas.String, phone: Schemas.Boolean,
    recus: Schemas.Int, servis: Schemas.Int
  }),

  buySilo: Schemas.Map({}),
  siloBought: Schemas.Map({ silos: Schemas.Int, cost: Schemas.Double, capS: Schemas.Int }),

  sold: Schemas.Map({ gain: Schemas.Double, rarity: Schemas.Int }),

  activateLock: Schemas.Map({}),
  /** client -> server: the player's own display name, as the client resolved it. */
  hello: Schemas.Map({ name: Schemas.String }),
  reclaim: Schemas.Map({}),
  actionRejected: Schemas.Map({ action: Schemas.String, reason: Schemas.String, antiCheat: Schemas.Boolean }),
  /** `payback`: the thief was taking their revenge, so this theft opens none in return. */
  youWereRobbed: Schemas.Map({ byName: Schemas.String, rarity: Schemas.Int, mutation: Schemas.Int, shieldSec: Schemas.Int, payback: Schemas.Boolean }),
  /**
   * server -> the robbed player: whom they may still rob through any shield, and for how long.
   * Parallel arrays, one entry per thief; sent on arrival and whenever the list changes.
   */
  /** client -> server: this client is listening now, so what waited for its return can be sent. */
  awayReady: Schemas.Map({}),
  revenges: Schemas.Map({ ids: Schemas.Array(Schemas.String), names: Schemas.Array(Schemas.String), leftSec: Schemas.Array(Schemas.Int) }),
  /**
   * server -> a returning player: everything that happened to their base while they were away,
   * oldest first, in one message so the client can show it as one screen. `kinds`: 0 theft,
   * 1 sentry, 2 trap, 3 gift, 4 a theft that was the thief's revenge, 5 a piece they were holding
   * when they left a full base, sold. `ids` is the other player's address when known, `codes` the item.
   */
  awayReport: Schemas.Map({ kinds: Schemas.Array(Schemas.Int), names: Schemas.Array(Schemas.String), ids: Schemas.Array(Schemas.String), codes: Schemas.Array(Schemas.Int) }),
  thiefPenalty: Schemas.Map({ ms: Schemas.Int }),
  stolen: Schemas.Map({ byName: Schemas.String, fromName: Schemas.String, rarity: Schemas.Int, mutation: Schemas.Int }),
  reclaimed: Schemas.Map({ byName: Schemas.String, fromName: Schemas.String, rarity: Schemas.Int }),
  /** server -> the origin's owner: a dropped item nobody reached went back to their base (or their stock). */
  itemHome: Schemas.Map({ rarity: Schemas.Int, mutation: Schemas.Int, stocked: Schemas.Boolean }),
  /** server -> everyone: somebody picked a dropped item up off the floor. */
  itemPicked: Schemas.Map({ byName: Schemas.String, rarity: Schemas.Int }),
  /** client -> server: the owner's account erases itself and arrives again as new (server/restart.ts). */
  restartAccount: Schemas.Map({ confirm: Schemas.Boolean }),
  /** server -> that account: done, or why not. */
  accountRestarted: Schemas.Map({ ok: Schemas.Boolean, reason: Schemas.String })
} as const

export const room = registerMessages(MESSAGES)

/** The reason a turret's stop gives in `stealFailed`: the thief's client says that stop from `sentryBlocked` instead. */
export const SENTRY_STOP_REASON = 'the sentry stopped you'

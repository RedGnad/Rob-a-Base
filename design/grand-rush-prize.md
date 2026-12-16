# Grand Rush prize: 100 MANA a day (design page; built on the branch `grand-rush-prize`, not committed, not online)

Status: the rule was validated by the founder on 15 Dec 2026 ("ok ca me vas"), with one more demand the same
day: the event must be visible in game, a player who comes during it must know something is going on. The
section "What the player sees" answers it; his word on it the same day: "ok si on fait pas au hasard mais
selon reference du genre et avec raisonement game design". Shown the build in images, his word the
same evening: "A part ca je valide tout", the exception being the object over the board (see moment 3). Built the same evening on the branch
`grand-rush-prize`, seen in the local preview, not committed and not online: see "State of the build".
Founder's frame, 15 Dec: 100 MANA to win per day, with anti-cheat and anti-bot, and a prize split
that follows known practice. Founder's frame, 14 Dec: MANA only as a fixed sum for a feat, never drawn at random.

## What it is

A seven-day test. For one hour from the Grand Rush (20:00 to 21:00 UTC) the server counts, for
each player, the number of DIFFERENT bases they robbed. The three best counts share 100 MANA. The
founder pays by hand after reading the report. Nothing is paid by the scene.

The count ran on the rush's ten minutes until 16 Dec 2026. That evening the founder saw players come
after 20:10 UTC and asked for the hour (« Il ne faudrait pas plutot compter l'heure »). One hour is
the median length of the listings on the events page that day (56 of 139 events last an hour, 33 last
two) and the length of Royal Match's Lightning Rush, the timed contest this page follows. The rush
itself keeps its ten minutes: the belt at double speed and the crate for those present at 20:00 sharp
are the reward for coming on time, as the genre's early-bird gifts are. Built on the branch, not online
yet: see "State of the build".

## The feat

- Score: one point per different base robbed during the hour. A theft counts where a robbery
  already ends today: the stolen piece standing on the thief's own shelf (`noteLanded`,
  `src/server/theft.ts`). The rarity of the piece does not count, so luck decides nothing.
- A second piece taken from the same base in the same hour adds nothing.
- Tie: the player who reached the score first.
- Floor: a minimum number of bases to be paid at all. The festive mission already asks for three
  different bases (`FESTIVE_BASES`, `src/shared/festive.ts`). The number for ten minutes is set
  after a timed local run, see "Open numbers".

## The split

| Place | MANA |
| --- | --- |
| 1 | 50 |
| 2 | 30 |
| 3 | 20 |

A place nobody reached above the floor is not paid and does not roll over. One prize per person
per day. Cost ceiling of the test: 700 MANA.

Why three places and not one: a rank prize that pays one player leaves everybody else with no
reason to come back. Why not a share for everyone present: each extra account would be an extra
share. Precedent approved by the Foundation on the events page: Battle Zone, "40 MANA, 30 MANA,
20 MANA, 10 MANA" to the top four.

## Who can win

- A signed-in wallet. The server reads `isGuest` on `PlayerIdentityData`; a guest sees their
  score and the line "sign in to win".
- Not the world's owner wallet and not a collaborator (Creator Fund Terms 5.3 already leaves
  their sessions out).

## Anti-cheat and anti-bot

| Risk | Answer | Practice it comes from |
| --- | --- | --- |
| A second account that lets itself be robbed | One point per base per rush: a fed account is worth one point | Our festive mission (three different bases) |
| Several accounts taking several prizes | One prize per person per day, decided at the review | Decentraland Rewards service: limit per address |
| Scripted client, fake position | Thefts are already resolved by the server from positions it reads itself | Decentraland Rewards service: presence and position checks |
| Throwaway and guest accounts | Signed-in wallets only | Decentraland Rewards service: beneficiary signature |
| A cheat found after the fact | Payment by hand, after the founder reads the report; a prize can be withheld; the rule says so in public | Creator Fund: rewards computed after review, paid within 14 days |
| A prize worth cheating for | Small daily sum | Rewards docs: no protection is complete, keep the value at stake low |

What the scene server cannot do: see a player's network address, so the "two players per network"
check of Drop Party Castle is out of reach here.

Why it matters beyond the 100 MANA: Creator Fund Terms 8.1 forbid activity generated "through bots,
scripts, fake or multiple accounts", "directly or through others", and 8.2 lets the Fund disregard
activity or exclude the creator.

## What the player sees

Seen in the local preview on 15 Dec 2026, on the real 20:00 UTC rush and on an ordinary one
(images in `Master/data/rob-a-base-event-2026-12-15/rush-what-the-player-sees-today.jpg`):

- Present at the opening: the bell, the crate on the stage with "<RUSH> GIFT" under it, its flight
  to the box button, the floor and the air in the rush's colour, the chip "GRAND x9 8:19" in the
  corner. The crate's moment is the same one the boss crate has (`client/crate-arrival.ts`).
- Arriving during the rush: no crate (the server pays who is present when it opens), and the rush
  card's four seconds run under the loading screen or under another window. What is left is the
  floor, the air and the corner chip. Nothing says what the event is or what to do.
- At any other time of day: nothing, except the countdown chip during the last hour.
- The daily Grand Rush looks like the ordinary rush that comes about every fifteen minutes, but
  for the word GRAND on the chip and the crate's tier.

The founder's word on the five moments (15 Dec 2026): "ok si on fait pas au hasard mais selon reference
du genre et avec raisonement game design". Each moment below names the practice it comes from and why
it fits here. The references were read the same day (list at the end of this page).

### What the genre does

- An event is a change of the world. The Events page of Steal a Brainrot gives every event a column
  "Environmental Changes": "The grass turns purple and pumpkins will appear near bases", "A pastel
  pink environment envelopes the map, a heart shaped chocolate box would appear above the Brainrot
  spawn". The event owns an object, placed over the lane everybody watches.
- A dated event is an appointment, and being early is what gets paid. Taco Tuesday is "every Tuesday
  usually at 6:00pm EST" and its page opens on a countdown; the host gives "an 'early bird' present
  to people who are playing around one hour before the event begins". Grow a Garden: "Players
  should be online at least half an hour before".
- The opening is staged on the central lane. "Sammy's Snap": the host's character "quickly runs from
  the start of the red carpet to the middle, growing with every step", snaps, and one image fills
  the screen.
- Each effect is said in one line. Grow a Garden's weathers each carry one: "Higher ACIDIC Fruit
  Chance!".
- A timed contest counts one unit and shows a short list. Royal Match's Lightning Rush: "5 players
  compete against each other by collecting lightning bolts", "The player with the most Lightning
  Bolts at the end of 1 hour ... wins", "only once a day". Pet Simulator 99's Clan Battles: "Your
  damage is your score", rewards by position, and a "Winner:" line kept for every past battle.
- Names are shown. Steal a Brainrot's Live Spawns Board "shows the most recent spawns ... with the
  player's display name", and a server reads "Sammy has spawned (a/an) (Brainrot Name) in your
  server!".
- Ranked prizes draw cheats. The Clan Battles page opens on its controversies: "The usage of macros
  to automate battles", "The usage of exploits", "Clans cycling members during battles".

### The five moments

1. Before: the appointment can be read in the world all day. The records board carries a standing
   line, "GRAND RUSH · 20:00 UTC · 100 MANA", and yesterday's three winners. The corner countdown
   of the last hour stays. Why: an appointment nobody can read is kept by nobody, and the last hour
   is the window the genre pays for (the early bird present).
2. Opening: as today (bell, crate on the stage, floor and air), and the Grand Rush card opens every
   day with the rule in one line: "Rob different bases. Top 3 share 100 MANA." Why: the staging is
   already the genre's, the one-line effect is what was missing.
3. Arriving late: the world says it before any text. The Grand Rush gets one object of its own over
   the belt, the prize, seen from every base, for the ten minutes only. It is the Mythic Box, the
   top of the crate ladder, the same every day. It was the day's rush crate in the first build; the
   founder asked whether a Cursed Box was rare at all (15 Dec 2026): it is the fourth rank of six,
   and a Gold Rush day would have shown the second. The card waits for a free
   screen instead of running four seconds under the loading screen. Why: this is the "environmental
   change" the ordinary rush already has (floor, air) and the daily one lacks; today the two look the
   same.
   The crate stays for those present at the opening. An earlier draft of this page gave it to late
   arrivals too; the references say the opposite (the gift pays for being early), and the event
   listing already says "the free crate goes to whoever is on the street at 20:00 sharp". A late
   player still gets the event: the belt, the score, the prize.
4. During: one unit, one short list. The corner chip carries the player's own count and rank,
   "GRAND 8:19 · 2 BASES · #3". Each base that counts pops "+1 BASE" beside that chip, whose edge
   turns gold. Not in the message column: a theft that lands already writes two lines there, and a
   third waited six seconds behind them in the first local run. The records board shows the live
   top three. Why: the score must be readable at a
   glance in the middle of a theft, and a rank among a few names is what makes a player go for one
   more base.
5. End: names. A results card opens in the middle of the screen for everyone present, once the
   screen is free: three names, their bases and their MANA. The winner reads "YOU WON 50 MANA", a
   guest reads "SIGN IN TO WIN". The winners stay on the board until the next rush ends. Why: the genre shows who won to those who did not, and that is tomorrow's
   reason to come.

What the references confirm in the rule above: one point per different base and a payment made by
hand after reading the report answer the three cheats the Clan Battles page lists.

## What gets built

1. Server: a per-rush count (wallet, guest flag, each robbed base with its time), closed when the
   rush ends.
2. A rush report line per player in the server log, and the three winners kept in Storage.
3. The five moments of "What the player sees".
4. The event listing gains the prize and its rule in three lines; the banner badge becomes the prize.

New branch. No key and no payment code in the scene.

## State of the build (15 Dec 2026, branch `grand-rush-prize`)

Committed as `82490b7` and online in `basewar.dcl.eth` since 15 Dec 2026, 22:20 UTC (the founder signed the
deploy). First paid rush: 16 Dec 2026, 20:00 UTC. Payment by hand to start with (the founder, the same evening).
The event listing was submitted the same evening and waits for the Decentraland team's review.

- The rule alone: `src/shared/grand-rush.ts`, with its switch `GRAND_PRIZE_ON` and its tests
  (`node --test tools/tests/grand-rush.test.ts`, nine, green).
- The count, the report and the stored winners: `src/server/grand-rush.ts`. The report is in the
  server log: one line per base that counts, then at the end one line per player and the line
  "TO PAY BY HAND ...".
- The screen: `src/client/grand-rush.ts`, `grand-rush-ui.tsx`, the chip and the card in
  `events.ts` and `ui.tsx`, the strip in `records.ts`.
- Seen in the local Explorer (image `Master/data/rob-a-base-event-2026-12-15/grand-rush-prize-in-game.jpg`):
  the card with the rule, the Mythic Box over the board (image `grand-rush-object-before-after.jpg`,
  same folder), the live ranking, "+1 BASE" at the chip, the
  results for a winner and for a guest, the strip after the rush with the last winner, the report.
- Also seen: a client that loads while the rush runs, with a tutorial window in the way. Once the
  window is closed the card opens with the rule (image `grand-rush-late-arrival-before-after.jpg`,
  same folder). The scene was reloaded for it; a true arrival from outside was not played.
- Not seen yet: two players or more in the ranking, the phone layout, a signed-in wallet (the local
  Explorer is always a guest; the test switch `GRAND_PROBE_GUEST_WINS` stood in for it).
- Collaborators of the world are not known to the scene: only the owner's wallet is left out by
  the code, the rest is the review by hand.
- Still open: the floor (three, the festive mission's number, until the timed run), the number of
  robbable bases live at 20:00 UTC, the listing text and the banner badge.

### The hour, built on 16 Dec 2026 (branch, not committed, not online)

- The window: `prizeWindowStart` and `windowOver` in `src/shared/grand-rush.ts`, `PRIZE_WINDOW_MS` one
  hour, with five tests (fourteen in all, green). The server opens the count on its own clock, no
  longer on the rush's (`src/server/grand-rush.ts`; the hooks in `events.ts` are gone).
- An hour is long enough for the server to sleep in the middle of it (two minutes after the last
  player leaves). The open count is written to Storage (`grand-rush:open`) every two seconds when it
  moves, taken back by a server that starts inside the same hour, and closed by the next server to
  start when the hour ended with nobody there; that report says "closed late", and nobody present then
  gets the results card.
- The screen: after the rush the chip stays, in the board's gold, "PRIZE 41:12 · 2 BASES · #1"; during
  the rush it already shows the hour's time, not the rush's. The card says "Rob different bases till
  21:00 UTC. Top 3 share 100 MANA." and opens once for a player who arrives after 20:10. The board reads
  "GRAND RUSH · EVERY DAY 20:00 TO 21:00 UTC", then "LIVE TILL 21:00 UTC" during the hour. The Mythic
  Box over the board stays for the hour.
- The card no longer names the crate given for being there while the prize runs: with the hour's end
  on its third line, four parts ran off the card. The crate's flight to the box button still says it.
- Seen in the local preview on 16 Dec 2026 with `GRAND_PROBE` (an eight-minute prize window around a
  three-minute rush; image `Master/data/rob-a-base-event-2026-12-15/prize-hour-before-after.jpg`): the
  chip and the card during and after the rush, the count taken back after a restart (three times), the
  report at the end. Found in that run and fixed: the card's clock ran under the loading screen and under
  the tutorial window, so a late arrival never saw it; it now runs only while the card is drawn (seen
  after the fix, behind the tutorial window during the rush and on a reload after it).
- The founder's word for the first evening (16 Dec 2026): the players who came between 20:00 and 21:00
  UTC count as if the hour had been the rule already (« doivent etre compté comme si ils etaient la »).
  Read in the server log of that evening: Luvlee17 robbed three different bases between 20:34 and 20:45
  UTC (paulyong, Jax Nightwing, the founder's own), a signed-in wallet with a claimed name; nobody else
  robbed a base, so one place is paid, 50 MANA, by hand.
- Then: the listing's end moved to 21:00 UTC (the edit sends the listing back to review).

## The test and its stop rule

- Seven rushes with the prize.
- Read in the rush reports: signed-in wallets present at each rush, and how many came on two
  different days.
- Proposed threshold (agent's proposal, to validate): keep the prize if ten different signed-in
  wallets took part over the seven rushes and three of them came on two different days. Ten is the
  number of new eligible players a week from which the programme reads a return rate.
- Below it: the prize stops, the listing stays.

## Open numbers, closed before launch

- The floor: how many different bases one player can rob in ten minutes (timed local run).
- How many robbable bases stand in the live street at 20:00 UTC (live server log, needs the
  founder's sign-in to the log tool).

## Sources read on 15 Dec 2026

- Creator Fund Program Terms, sections 5.2, 5.3, 8.1, 8.2 (`decentraland.org/creator-fund-terms`).
- Creator Fund Program Rules (`docs.decentraland.org/creator/earn-in-decentraland/program-rules.md`).
- Decentraland Rewards, overview and integrations (`docs.decentraland.org/creator/rewards/`).
- Events API (`events.decentraland.org/api/events`): Battle Zone and Daily Drop Party listings.
- Genre references for "What the player sees" (fandom wikis, MediaWiki API, read 15 Dec 2026):
  Steal a Brainrot `Events` (rev 196101), `Admin_Abuse` (rev 181179), `Taco_Tuesday` (rev 195750),
  `Live_Spawns_Board` (rev 113008); Grow a Garden `Admin_Abuse` (rev 155898), `Weather`; Royal Match
  `Lightning Rush` (rev 6344); Pet Simulator `Clan Battles (Pet Simulator 99)` (rev 238524).

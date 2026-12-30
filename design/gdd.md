# Rob a Base - GDD & V0 / V1 Scope

> Updated on 14 December 2026 for build `398d` (live since 13 December 2026). Sections 0 to 8 describe the game as it
> runs today; sections 9 and 11 are kept as they were written on 20 November 2026; section 12 is new. Seasonal
> decorations and developer tools are left out on purpose.

| | |
|---|---|
| Public experience title | Rob a Base. IP and [Content Policy](https://decentraland.org/content/) self-check: clear. Own name, own code, own models and UI. The tycoon-and-theft genre is not owned; the concept was inspired by the Roblox game Steal a Brainrot, and nothing of it is reused: no asset, no name, no character, no trade dress. |
| Deployment target | World `basewar.dcl.eth`, live |
| Studio / team name | Red.G |
| Date | 2026-12-14 (first written 2026-09-25) |
| Contact (Discord + email) | Given to the program directly |

---

## 0. TL;DR

| | |
|---|---|
| **Player promise** | You are a tycoon on a public street. You display loot to earn while you sleep, and anyone can walk in and rob it. |
| **Primary player** | For players who already enjoy Roblox-style tycoon and steal games or idle progression, arriving alone from Discover or the mobile app, looking for a three-minute visit that pays out on a street where someone might rob them. |
| **Current status** | Live and publicly listed since 27 August 2026. Current build `398d`, deployed 13 December 2026. Playable on desktop and on the Decentraland mobile app: https://mobile.dclexplorer.com/open?realm=basewar.dcl.eth (desktop: https://decentraland.org/jump?realm=basewar.dcl.eth). 4th place, Decentraland Friendzone Mobile Buildathon, September 2026. V0 passed on 1 December 2026. |
| **Requested round** | V1 (first complete playable version), scoped on 27 November 2026 |
| **Live at end of the round** | A new player understands the game within ten seconds, has a base earning within the first minute and is guided step by step through opening, shelving, collecting, buying, robbing and locking, each step paid. Anyone can rob any standing base, owner online or asleep, and every robbery shows its start, its interruption and its success. Returning players are paid on a welcome-back screen and shown their next goal. A raid boss gives a group something to do together four times an hour. What remains to close the round: playtests with new players, and frame-rate figures on a named phone. |

---

## 1. Player Promise

**One-line promise.**
You have a base on a public street. You display loot to earn while you sleep, and anyone can walk in and rob it.

**One familiar comparison.**
It is an idle tycoon where the shelf is in public: your income is on display, and the other players are the risk, or the alliance.

**Why this game.**
The tycoon-and-steal loop is fun and addictive, it gives players a strong reason to return, and it creates social standing between them. We also wanted to prove that a full game, and not a demo, fits one thumb on the Decentraland mobile app.

---

## 2. First Minutes and How to Play

| Time | Player experience |
|---|---|
| **0 to 5 seconds after control** | A welcome card shows four pictures of the game: a tower, a crate on the belt, coins over shelved loot, a thief carrying loot. You tap START and face the belt beside a square that reads BUILD HERE. |
| **5 to 10 seconds** | You tap BUILD BASE and your base rises on the square, your first crate ready to open. |
| **10 to 60 seconds** | A card names each step and its reward, and a hand points at the button. Three taps break the crate, the item rolls its rarity, you put it down and its coin counter starts to climb. |
| **1 to 3 minutes** | You collect, buy a crate from the belt, then take or gift a neighbour's item; each step pays. A corner plate names your next goal, the second storey. |
| **3 to 10 minutes** | The last step locks your door. A crate bought on the belt walks home and can be outbid on the way. Four times an hour a raid boss appears among the bases, and everyone who deals a tenth of its life wins a crate. |
| **Natural stopping point** | Your shelves keep earning while you are away, and the welcome-back screen pays it out next time. |

**Player-facing How to Play.**

- Open crates, shelve loot, collect coins
- Coins buy storeys, crates and gear
- Anything on show can be robbed

---

## 3. Core Loop

| # | Step (verb) | What the player does | Why do it again? |
|---|---|---|---|
| 1 | Open | Tap the action button three times on a crate: the lid bursts and the item is revealed with its rarity and mutation, then goes to your hands | The roll is different every time: 7 rarities and 14 mutation states, and the rare rolls are what the street sees. |
| 2 | Shelve | Tap PUT IT DOWN at a free slot: the item takes its place on the storey, a coin counter appears above it and your income per second rises. A full storey offers SWAP and SELL instead | Income is cumulative and permanent, and every shelved item is also bait. |
| 3 | Collect | Tap COLLECT, which shows the amount waiting, or walk into the gold coin above an item: the coins fly to your total | Coins are the only way to buy the next storey, the next crate and the gear. |
| 4 | Rob | Tap STEAL on a neighbour's item from up to ten metres, then stay within twelve metres for six seconds plus two per rarity. The owner is alerted by name at once, and if they are away the alert waits for their return. Carry the item home over your head, under fire from their sentries | Their best shelf is always worth more than your next crate, it can be taken whether they are online or asleep, and they now owe you a visit. |
| 5 | Defend | Tap LOCK BASE at your door post for sixty seconds, arm a sentry on a storey, set a trap, cloak, taser or bomb | Everything you built is on display, and the alert tells you when it is happening. |

| | |
|---|---|
| **One complete loop takes** | From a placed base to a shelved item: 11 to 49 seconds for six of the nine new players who got there in the 25 November playtest (server log). The earlier payoff is the reveal at ten seconds: the rarity roll lands before any of the money does. |
| **Decision, challenge or expression** | Shelve the item, swap it or sell it, which storey to fill, spend on a storey, a silo or gear, lock the door now or keep the cooldown, fuse three items of one rarity into one of the next, farm your own crates or go and take a better item from a neighbour. During a theft: hold the six seconds in the open, or wait for the owner's sentry to run out of charges. Players who tested it singled out the escape shootout as the most fun part of the game. |
| **Shortest satisfying visit / typical session** | 3 / 15 minutes, as designed; not yet measured. Three minutes is collect, one crate, one shelf. |
| **Why repetition 10 differs from repetition 1** | The street is the content: other players' towers, shelves and prices change between visits. On top of that, the roll table (7 rarities by 14 mutation states), rushes on ten themes every fifteen minutes, luck windows that double the rolls, a raid boss four times an hour, the fuser, and thirty prestige tiers. Players who tested it also named the items themselves as the reason they kept opening crates, which is what the table is there for. |

**Pillars.**

1. **Nothing on show is safe.** Income requires exposure.
2. **One thumb plays the whole game**, one action button whose picture is the verb.
3. **Your neighbours are the level.** Their towers are the content and their names are the memory.

---

## 4. Why Players Come Back

### 4.1 The next-day (D1) sentence

> "A player who enjoyed their first session returns the next day (D1) because Hook 1, the shelf income earned while they are away, runs at 35 percent for up to an hour and a half of production, about four hours of absence (up to about twenty-one with six silos): the game says so after the first collect, and the welcome-back screen pays it out the moment they walk in."

### 4.2 The progression chain

> Repeatable action, persistent reward, new capability or status or social role, new decision or challenge

| Moment | What persists or has been built? | What becomes possible next? | How can another player tell? |
|---|---|---|---|
| **End of first session** | A base standing on the street with the owner's name on its sign, a few items shelved and earning, the six guided steps paid, the door locked once | The second storey at 200,000 (six more slots), the first sentry, the first daily quests | The tower and its sign are public, the shelves are visible from the street, gold steps under the best items show their value, and the top eight are on the plaza's records board |
| **End of first week** | Several storeys, a sentry armed per storey, gear owned out of eight types, silos for longer absences, one full seven-day reward cycle, collection progress on 98 item combinations | You can defend, raid another base, survive a shootout and fight the boss with others, and you are now worth robbing | Tower height reads from anywhere on the plaza, sentries fire in public, the records board names you |
| **Week 3 and beyond, what takes more than two weeks** | Prestige, thirty tiers: the base resets and the multiplier is permanent. The full collection cannot be rushed, because the rolls and the luck windows gate it. The collection pays in base skins, thirteen of them, one per mutation: six of a mutation's seven rarities in the index unlock its skin, and the owner picks which one the base wears | Higher prestige unlocks the upper storeys (storey n needs prestige n minus 2), more gear, and a longer free lock, ten seconds more per tier | A twelve-storey tower is a landmark on the street, and a skinned base is repainted in its mutation's colours, readable from the plaza edge |

You come back the next evening and the welcome-back screen pays out the night: your shelves ran while you slept. Two items are missing and the screen names who took them, so the action button already says REVENGE in front of their shelves. You spend the night's money on the fourth storey, arm a sentry on it, and leave the door unlocked because the lock is on cooldown and the good item is upstairs.

**Currency:** coins are earned by shelf income, selling items, collecting coins knocked loose on the plaza and the raid boss's rain, and spent on crates, storeys, silos, fusions, luck, gear, sentries and prestige. Every purchase shows its price on screen. Coins leave the game on prestige and when an item is stolen, since the shelf that produced it stops. Shooting a player pays at most a tenth of the shooter's own production, less on repeat hits. **Main abuse risk:** a player using a second account to feed themselves easy thefts. The state is server-authoritative and every theft alerts the owner by name, so the pattern is visible, but nothing blocks it today.

### 4.3 Two return hooks

| Selected hook | Exact trigger or timing | What the player anticipates | Reminder channel plus no-reminder fallback |
|---|---|---|---|
| **1. Appointment timer**, the offline shelf income | Shelves earn at 35 percent of normal income while the player is away, up to an hour and a half of production (about four hours of absence); each silo adds an hour of production, six at most. Whatever happened meanwhile waits too: every theft and every sentry report is kept for the absent owner and told on arrival, and an absence costs more the longer it lasts: a quarter of the items on the first day, one floor at most, behind a red glass seal after that; then the same share of what is left every eight hours; past seven days the turrets are off and one floor a day may leave. One thief may take the whole share in a row. A night's sleep never costs the shelf, a week away does | The payout waiting at the door, the name of whoever came, and what their sentries did about it | Fallback without any reminder: a line after the first collect says the shelves keep earning while away, the silo line says how long, and the welcome-back screen pays it out on arrival with the next goal |
| **2. Recurring scheduled event**, the grand rush | Every day at 20:00 UTC, ten minutes, double tempo on every crate and every shelf | The one hour where the street is crowded and everything pays twice | No reminder outside the game yet (no Event listing found on 14 December 2026). In game: GRAND RUSH IN mm:ss during the hour before, and random rushes of five minutes every fifteen minutes in between |

---

## 5. Social by Design

**The repeatable social loop**

Player A touches an item on Player B's shelf, which alerts B by name at once. B answers: run back, shoot the thief, seal the door or arm a sentry. Either the item lands in A's tower or B recovers it inside the twenty-second window. Both are told how it ended, the outcome is public on both towers and on the records board, and B keeps a revenge right on A for up to eight hours: the action button says REVENGE in front of A's shelves, which is the reason to come back to them.

**The disappearance test**

Less than we assumed, and playtests corrected us here. If every other player vanished but their towers and data stayed, robbing still works: the towers stand, their shelves are stocked, their sentries still fire and take their tithe, and the alert is kept for the absent owner whenever they return. What dies is the live half: the chase, the shootout, retaliation in person, the crowd bonus, the group fight against the raid boss and outbidding a crate in transit. Feedback from a Decentraland community member who played it was that robbing bases whose owners were not there was their favourite part, which is why the asynchronous layer is designed rather than tolerated.

**From strangers to a group**

Every base carries its owner's name on a sign over its gate, so the street reads as people, not props. Walk within ten metres of a shelf and the action button offers STEAL, and standing near other players raises everyone's income. Four times an hour the raid boss gives strangers one target: its health bar is shared, each player sees their own share of the damage under it, and everyone who dealt a tenth of its life wins a crate.

**Recognition and continuity**

The name is above the avatar, on the base sign, and in the theft alert. What persists between two players: the revenge right (a day from the return of the player who was robbed), the journal of the last forty events, the top eight of the records board, and a tower they recognise. A player who robbed you yesterday is a name you check for when you arrive.

**Quiet hours and player counts**

When nobody else is online, a solo player can still do everything, stealing and the raid boss included: the other towers stand, and their shelves and sentries are live. Asynchronous social play therefore works at 1 online player plus one standing base, and the live half (chase, shootout, retaliation in person, crowd bonus) becomes viable at 2 players. The ideal group is 5, because each player present adds 15 percent income to everyone, capped at 60 percent with four others. Measured: the 9 December 2026 playtest had 11 players, 9 to 10 of them present at once for over twenty minutes (server log). TBD: peak concurrent players outside playtests, from the program dashboard. The server holds a ledger of 385 objects and evicts the base of the longest-absent owner, never a player who is present. A solo arrival meets someone by design because there is one street and one plaza: the belt, the merchant, the fuser, the boss and the rushes all happen in the same place.

**Drop-in / drop-out**

A newcomer is playing in five seconds: build on the free square in front of them, and if the square was just taken the server puts the base on the nearest free one and says so, never a refusal. A brand-new account's base is closed to everybody else for thirty minutes from the arrival, whether its owner is here or not, or until they rob someone: it stands inside the blue force field, and touching it says whose base it is and how long is left. A gift can still be handed over from the edge. When a player leaves, their tower stays up, keeps earning and stays robbable. Nothing breaks if anyone leaves mid-theft: the item is either carried home or dropped and recoverable.

**Visible play (the bystander test)**

You see a player run down a ramp holding someone else's item over their head in both hands, the real model swaying with each step, while a sentry fires at their back.

**Shareable play (the memorable moment)**

The door seals one second before you reach the shelf, with the owner's name on the sign and the timer running in your face.

**Bring-a-friend**

You want a specific person when your shelves are full and the street is empty: their presence alone pays you 15 percent more. Once they are there, the game has its other half, because a theft only means something when the owner is someone who will come back for you.

---

## 6. Mobile-First

**Every core-loop verb on touch.**

| Core-loop verb | How it works with touch controls |
|---|---|
| Open | Tap the action button three times |
| Shelve | Tap the same button at a free slot; on a full storey it offers SWAP, and SELL sits on the shelf |
| Collect | Tap the action button, which shows the amount waiting, or walk into the coin |
| Rob | Tap the item, then stay inside twelve metres while the bar fills; one picture, one timer |
| Defend | Tap the action button at the door post to lock, tap the weapon disc to draw and fire; sentries, traps and gear are bought in the shop |

**UI plan.**
One context action button in the right thumb zone, whose picture always shows the verb it will perform, set on an arc with the OPEN disc (it carries the number of crates waiting), the weapon disc, the menu disc and the jump. Money, income and goals sit at the top and in one corner plate; guided steps come as one card at a time. Every icon is generated by a script and brought to one optical extent, and the jump and glider icons are the mobile client's own, so our pad and the client's pad speak one language. Desktop gets the same pad, larger, with the key for each disc on a small plate.

**Performance.**
Target: 60 fps on recommended desktop hardware, 30 fps on the Decentraland mobile app. The scene holds itself inside the mobile content limits by construction, not by hope: the server keeps a ledger of draw calls (710 for the street when every base is far, out of 1,100 with the decor and the detail of the nearest bases) and charges each base what it really draws, storeys, pieces and sign, and the level of detail is driven by the same budget, so the nearest bases render in full and far ones as silhouettes. A storey is four merged models; far away, storeys are joined in blocks of 2, 4 and 8 so a tower draws as a handful of meshes. Triangles are counted the same way, against the mobile warning of one million for the scene: a far storey wears the same fort without its cut edges (1,082 triangles for 2,912 in full), the server admits a base to the street only if the street's far triangles stay under 463,000, and the client buys the full detail of the nearest bases, turrets and podiums included, inside 950,000 on a phone and 1,300,000 on a computer (where the per-parcel figure for our 144 parcels, 1,440,000, is advisory). A base whose walls are within 6 m of the player, measured from the walls and not from the centre, is always drawn in full. Item models are shared. Every client reports its frame rate once a minute with its platform and the number of players present. Desktop, measured at the 9 December 2026 playtest with up to 10 players present: median frame rates from 30 to 116 per player, on machines we do not know. TBD: a frame-rate figure on a named phone at a named player count; the build records it automatically the first time a phone player stays a minute.

Desktop measurement, 2 Dec 2026 (V1 scope, section 7). Device: MacBook Pro 13" M1 2020 (`MacBookPro17,1`), 8 GB RAM, macOS 14.7.3, Decentraland Explorer 1.24.4, client quality preset 2, window 2774 × 1694, local preview (scene server on the same machine). One player (one Explorer window); the other bases are absent owners. Each figure is the mean render frame rate of two 8 s samples from the Explorer's own `get_performance_stats`, camera in third person.

| Viewpoint | 2 bases (141 k triangles, 530 entities) | 16 bases, the full street (485 k triangles, 2 160 entities) |
|---|---|---|
| Arrival, at the spawn, facing the street | 54 fps | 47 fps |
| Inside one's own base, facing the shelf | 51 fps | 45 fps |
| West end of the street, looking along it | 60 fps | 55 fps |

At most one hiccup frame (over 50 ms) per 8 s sample. This machine is below Decentraland's published minimum for a Mac (16 GB RAM; recommended: Apple M1 Pro or M2, 32 GB; `github.com/decentraland/docs`, `player/faqs/decentraland-101.md`, read 2 Dec 2026), so these figures are a floor, not a check of the 60 fps target, which names recommended hardware. Still to measure: recommended desktop hardware, a named phone, and more than one player (a second window on this machine risks the machine itself).

**Desktop-only dependencies.**
None. The game was designed on the mobile client first and the desktop client runs the same code and the same pad, larger.

---

## 7. World, Look and Story

**Story / world.**
A public street where every tenant pays for their tower by putting their loot where everyone can see it. Nothing is insured, and the only law is the door lock and whoever is standing on your ramp.

**Visual direction.**
Towers are storeys of a toy fort, gate and battlements, with the owner's name on a sign over the gate, so the street reads as a row of names at a distance. Each tower's accent colour is its owner's, or the colours of a mutation skin their collection unlocked. Objectives are the only lit things: shelved items glow on their slot and stand on gold steps as their income grows, a sealed base stands behind red glass, a thief kept out alone meets a blue force field, a sentry is a toy cannon on a tower's foot, and the item in a thief's hands is held over their head so a bystander can follow the theft across the plaza on a small screen. Our signature shot: a twelve-storey tower in full daylight, its shelves lit, one avatar carrying a stolen item down the ramp.

---

## 8. Audience and Comparables

**Primary player plus arrival context.**
For players who already enjoy Roblox-style tycoon and steal games or idle progression, arriving alone from Discover or the mobile app, looking for a three-minute visit that pays out on a street where someone might rob them.

**How the first group arrives.**
The first real groups came from the program's playtests, the World's Places listing and the audience of the Friendzone buildathon where the game placed 4th; the daily 20:00 UTC grand rush is the fixed time that concentrates them. Overlap is cheap here because the social threshold is two players, not a full lobby.

**Deliberately not for.**
Players who want their progress protected; here everything on display can be taken by someone else.

**Comparables**

| | Comparable A, outside Decentraland: Steal a Brainrot (Roblox) | Comparable B, outside Decentraland: Clash of Clans |
|---|---|---|
| **What we observed works** | Public shelves as the whole economy, a theft alert that names the thief, a one-tap loop a child understands in ten seconds, and a collection absurd enough to be worth showing | Offline production collected on return, raiding other players' bases, a shield that protects an absent player, and revenge as a named relationship rather than a score |
| **What does not fit our audience or context, and why** | It lives in small private instances, so the thief is a stranger you never meet again, and its social layer runs on text chat, which we cannot assume in Decentraland | Its raid runs against a snapshot of a base, so the owner can never be there and the defence is a layout rather than a play. Its progression is also paced by paid timers |
| **What we will do differently** | One shared persistent street with owner names, server-authoritative theft, and an offline income cap that gives a reason to return the next day | One street, both modes and never a snapshot: the theft is live and in person when the owner is home, asynchronous against their standing tower when they are not. The shield is not bought, it is granted by a theft and scaled by how long the owner had really been away, one minute if they are standing there and eight hours if they are asleep, and revenge walks through it |

---

## 9. V0 Scope & Sign-Off Criteria

*Kept as written on 20 November 2026.*

### V0 Objective

Make the existing tycoon-and-theft game immediately understandable, reliable and balanced for new players.

The 17 November playtest confirmed that the core game is enjoyable, particularly stealing, collecting and base progression. V0 focuses on resolving onboarding, usability, gameplay bugs and balance issues rather than adding features.

### Required V0 Deliverables

**1. First-session onboarding**

- Guide players through placing a base, opening a crate, shelving an item and collecting income.
- Explain that shelved items generate income and can be stolen.
- Make the next objective clear without lengthy tutorials.

Sign-off: 4 of 5 new players complete the first loop without coaching.

**2. Controls and UI**

- Ensure contextual actions reliably perform the displayed function.
- Show available coins clearly when shopping.
- Clarify messages including "pot full" and "floor full".
- Reduce UI clutter and distinguish important interactive objects.

Sign-off: Players understand essential controls and can progress without confusion or becoming stuck.

**3. Gameplay reliability**

- Fix failed base placement, item selling and placement bugs.
- Resolve conflicting contextual actions around the fuser and income collection.
- Fix outbidding and cooldown errors.

Sign-off: The full build, collect, upgrade and rob loop works without blocking bugs.

### V0 Validation

- 4 of 5 new players complete the initial loop independently.
- Essential controls and UI are clear.
- No gameplay-blocking bugs remain.
- Multiplayer and asynchronous theft work reliably.
- Core gameplay works on desktop and mobile.

---

## 10. V1 Scope

Defined by the program on 27 November 2026 in the document "Rob a Base: V1 Scope", after V0 passed. Objective: develop V0 into an accessible, polished multiplayer tycoon game that new players can understand immediately, enjoy independently and choose to return to. Its sign-off checklist asks seven questions: a new player understands what to do within 10 seconds; establishes a base and starts earning within the first minute; understands how to earn more and expand; can compete with established players; the game is enjoyable when nobody else is online; there is a compelling reason to return tomorrow; the game is stable, readable and easy to play on desktop and mobile. Section 12 reports against it.

---

## 11. V0 Report

*Kept as written on 20 November 2026.*

Build: live on basewar.dcl.eth since 20 November 2026 (build 2460). Everything below is in that build. The sign-off figures are to be measured at the playtest: the server logs every tutorial step reached and every collect, per player.

**1. First-session onboarding**

| Scope item | What changed | Status |
|---|---|---|
| Guide players through placing a base, opening a crate, shelving an item and collecting income | A six-step guide: Place your base, Open your box, Shelve your piece, Collect your coins, Buy a box, Steal or gift an item. One step at a time, and the button to press pulses. A new player arrives on a free square, facing the plaza, under a large animated BUILD HERE. On a square that cannot be built, the text says FOLLOW THE ARROW and a gold arrow over the player points to the nearest free square. | Live |
| Explain that shelved items generate income and can be stolen | A coin rises from each shelved item and lands in a gold coin that waits above it. The amount waiting grows on the COLLECT button. Pressing COLLECT, or walking into a coin, banks everything. The last step asks the player to steal from a neighbour or gift them an item. | Live |
| Make the next objective clear without lengthy tutorials | A step chip in the corner carries the icon of the button to press. A help line appears only after twelve seconds without progress. A marker and an arrow show where to go. No text screens. | Live |
| First purchase within reach | The welcome box never rolls the lowest rarity, and a new account's first Basic Box costs 800 instead of 2,018, once. | Live |
| **Sign-off: 4 of 5 new players complete the first loop without coaching** | | To measure at the playtest |

**2. Controls and UI**

| Scope item | What changed | Status |
|---|---|---|
| Contextual actions reliably perform the displayed function | A press on a square that cannot be built no longer does nothing. SELL works with a mouse click on desktop, not just a key press anymore. A purchase with a short balance collects the waiting coins first instead of refusing. COLLECT is offered first during its step. | Live |
| Show available coins clearly when shopping | The main coin counter stays on screen while the menu is open. | Live |
| Clarify messages including "pot full" and "floor full" | The word "pot" is gone: "full: collect to keep earning". A full base now reads "BASE FULL · SELL, FUSE OR BUY A FLOOR". A quest that named a box that does not exist was renamed. | Live |
| Reduce UI clutter and distinguish important interactive objects | A duplicate balance was removed from the menu header. The fuser was rebuilt to read as a machine. Step texts now fit their plates on desktop. Claim buttons animate one at a time. | Live, partial: no wider pass yet |
| **Sign-off: players understand essential controls and can progress without becoming stuck** | Three dead ends were closed: gliding out of the map, a first item returning to its shelf by itself, and a last step that needed a theft when no theft was possible. | To confirm at the playtest |

**3. Gameplay reliability**

| Scope item | What changed | Status |
|---|---|---|
| Failed base placement | The dead press on a refused square is fixed. The reported case of a press on a valid square doing nothing was not reproduced. Every refused or ignored placement is now logged. | Live, one case under watch |
| Item selling | Fixed on desktop (see above). | Live |
| Item placement | No placement bug was reproduced. | Nothing open |
| Conflicting actions around the fuser and income collection | Players read "pot" as the fuser. The word is gone and the fuser no longer looks like a container. | Live |
| Outbidding and cooldown errors | The 30-second lock that stopped a bidding duel after two outbids is removed. The player who is outbid is refunded. An outbid now completes the Buy step. | Live |
| Raids by several players | The game was designed for neighbours to raid a base together, and the shield worked against it: after the first theft it closed the base to everyone. A theft, or a sentry shot, now closes the base to that thief only, behind a force field everyone sees, so other players can keep raiding and a defended base rewards cooperation. | Live |
| Shooting economy | A tester reached 300,000 coins by shooting other players. Shooting now pays at most a tenth of the shooter's own production, repeat hits on the same target pay less, and a player hit six times in three seconds is briefly shielded. | Live |
| Defences | A tester found the trap too expensive for what it did: a visible plate that lasted thirty minutes and only stopped someone empty-handed. The trap now waits in its owner's base until someone steps on it, puts them out at the door, closes the base to them and sends a stolen item back to its shelf. A sentry shot puts the thief out the same way, without the seven-second freeze. | Live |
| **Sign-off: the full build, collect, upgrade and rob loop works without blocking bugs** | | To confirm at the playtest |

**V0 validation**

| Criterion | Where it stands |
|---|---|
| 4 of 5 new players complete the initial loop independently | To measure at the playtest, from the server log. |
| Essential controls and UI are clear | To confirm at the playtest. |
| No gameplay-blocking bugs remain | None known. One minor desktop issue is open: after aiming, the camera can stop following the mouse until the weapon is drawn again. |
| Multiplayer and asynchronous theft work reliably | Reworked since 17 November. Several players can raid one base (see above). What an absent owner can lose grows with the absence, in three stages (a day, a week, beyond); each time that share is gone the base seals behind red glass that only the owner can cross, until the next share opens or they return; the owner's lock seals it the same way for a minute. A sentry shot puts the thief it hits out at the door, behind a force field that stops them alone for a minute. A trap freezes, expels, and closes the base to the intruder. Shooting rewards are capped (see above). Built and live, checked alone against test bases, not yet with two live players. |
| Core gameplay works on desktop and mobile | Desktop: played end to end as a new account on 20 November. Mobile: the scene's content budget is counted and kept under the mobile limits, and name signs now show on every base. The November changes have not yet been checked on a handset. |

---

## 12. V1 Report

Build: live on basewar.dcl.eth since 13 December 2026 (build `398d`). Everything below is in that build. "Live" means built, deployed and seen working in the desktop Explorer; what has not been seen on a handset or with a second live player says so. The playtest of 9 December 2026 (11 players, all on desktop) ran an earlier build, `f9cf`: the step cards, the merchant and the boss crates were built after it, from its feedback.

**1. First-time user experience**

| Scope item | What changed | Status |
|---|---|---|
| Communicate the player promise immediately | A welcome card with four pictures of the game: a three-storey tower, a crate on the belt under its price, coins rising over shelved items, a thief carrying an item under a neighbour's sign. | Live |
| Make the first action obvious within five seconds | The player arrives facing the belt and the plaza, beside a free square under an animated BUILD HERE, with a beacon, an arrow over their head and the action button reading BUILD BASE. | Live |
| Guide placing, opening, shelving and collecting | One card per step, each with a picture of the game, one sentence and its reward; a hand points at the button to press; on success the reward sound plays and the coins fly to the counter. Six steps: open, shelve, collect, buy, steal or gift, lock, worth 3,600 coins in all. Building the base is guided but no longer a step of its own. | Live |
| Make the relationship between items, rarity and income clear | Every shelved item shows its income above it and stands on gold steps from 10, 100, 1,000 and 10,000 coins per second; its pedestal keeps its rarity colour. | Live |
| Introduce robbing and defending once the economy is understood | Steal comes after buy, lock comes last. A brand-new account's base is closed to everybody else for thirty minutes from the arrival, or until its owner robs someone (protection timed as in Travian, ended by one's own attack as in Grepolis). Everybody else sees it inside the blue force field; its owner does not, and reads NEW HERE · SAFE on their own sign. | Live |
| Communicate how to expand and acquire better defences | A corner plate names the next goal: the next storey, the prestige it waits for, or the first sentry right after a theft. The prestige screen lists what each prestige opens. | Live |
| Short, action-led instructions | One sentence per card, no text screens. A step card for the fuser opens the first time a player holds three items of one rarity. | Live |
| Works without the creator and during a multiplayer session | In the 25 November playtest (build `e406`), of 15 new accounts, 12 placed a base, 10 opened a crate, 9 shelved an item and 7 collected. The step cards came after the 9 December playtest. | To measure at the next playtest |

**2. Economy and personal progression**

| Scope item | What changed | Status |
|---|---|---|
| Communicate how to sell an item | SELL on the shelf in front of an item when the base is full, as well as on an item in hand; a full base with a crate waiting reads "base full: sell a piece at its stand", and an item in hand with no room reads "base full: sell it or swap it". | Live |
| Review the cost of the second storey | 200,000 instead of 800,000. Simulated time to reach it (`tools/economy/sim.js`): 14 minutes instead of 51. | Live, simulated, not measured on players |
| Storey versus prestige | The goal plate says when the next storey waits for a prestige; the prestige screen says what it opens. Storey n needs prestige n minus 2. | Live |
| Resolve a full base when carrying a new or stolen item | SWAP exchanges the carried item with a shelved one. An item of one's own with no room is sold, never destroyed, if its owner leaves. Three items of one rarity can be fused into one of the next. | Live |
| Players cannot get stuck in an early loop | The next-goal plate; a purchase with a short balance collects the waiting coins first; every purchase now shows its price on screen (a tester read the collect as a refund). | Live |
| First meaningful upgrade within a first session | See the second storey above. | To confirm at the playtest |

**3.1 Robbing**

| Scope item | What changed | Status |
|---|---|---|
| Clear when a robbery starts, progresses, is interrupted or succeeds | A bar fills while the thief holds; the owner is alerted by name; an interruption is told to both the owner and the thief; success puts a GET IT HOME plate over the thief, then GOT IT HOME and a burst when the item lands on their shelf. | Live |
| Stolen item visible, as its real 3D model | Every carried item is its real model, held over the head in both hands; it tips and lifts with the carrier's run, on every player's screen. | Live, not yet seen on a handset |
| What to do to secure the item | The GET IT HOME plate. | Live |
| Escape stays enjoyable | Sentries fire at the carrier, a shot can knock the item loose, and coins knocked loose fall on the plaza for anyone to pick up. | To judge at the playtest |

**3.2 Defending**

| Scope item | What changed | Status |
|---|---|---|
| Lock easy to discover and activate | Lock is the last guided step; at the door post the action button reads LOCK BASE. | Live |
| Differentiate shield, force field, sentries and traps | The seal (nobody but the owner) is red glass with a thick frame; the force field (one thief kept out, or everybody during a newcomer's first half hour) is a thin blue lattice; a sentry is a toy cannon; a trap waits hidden in its owner's base. | Live |
| Sentries recognisable as defences | A toy cannon on a tower's foot, in three tiers: GUARD, TURRET, BATTERY (3, 8 and 20 charges). | Live |
| Better feedback when shooting, clear when a shot stops a robbery or pays | A hit flashes and bursts on the target; a hit player shielded for a moment shows a capsule; the shot that breaks a theft or knocks the item loose has its own sound and burst and pushes the thief back; coins it knocks loose land on the floor. | Live |
| Impact of shooting satisfying for the defender | | To judge at the playtest |
| Meaningful defence before expensive equipment | The free lock (a guided step), the cheapest sentry tier named as the next goal right after a theft, and newcomer protection. | Live |

**4. Retention and reasons to return**

| Scope item | What changed | Status |
|---|---|---|
| Communicate that shelves earn while offline | A line after the first collect says so; the silo line gives the time it covers in hours of absence. | Live |
| Satisfying welcome-back moment | At every return after 30 minutes away: the amount counts up beside a pile of coins, the night's thefts and defences are listed with each item's picture (or the three best earners on a quiet night), the next goal is named, and the coins fly to the counter on close. | Live |
| Next achievable goal clear | The corner plate, also on the welcome-back screen. | Live |
| Rush events visible and understood | The sky changes colour, a card names the rush, its effect (more crates on the belt, income multiplier) and its time left; GRAND RUSH IN mm:ss in the hour before the daily one. | Live |
| Balance offline income and offline vulnerability | The offline cap went from one hour to an hour and a half of production (about four hours of absence, simulated); an absent owner loses a quarter of their items on the first day, one floor at most, the same share of what is left every eight hours up to the seventh, then one floor a day with the turrets off; on their return, revenge on each thief stays open for a day. | Live |
| Something to do in quiet hours | Robbing standing bases, the raid boss (four times an hour, even with one player present), daily quests and the seven-day rewards. | Live |
| Crates that arrive without a press are noticed | A tester did not notice a crate they had received. Gifted, delivered, rush and boss crates now come to the middle of the screen, then fly to the crate button, whose number rises on landing. | Live |

**6. Visual polish and marketability**

| Scope item | What changed | Status |
|---|---|---|
| Distinguish loot, defences and interactive objects | The base square, a crate and a carried item show a green silhouette when they can be pressed, and the action button takes their verb. Sentries are cannons. A merchant on the plaza opens the shop. | Live |
| Rarity and value communicated consistently | Rarity colour on every pedestal, gold steps for income, crate colour carried by the belt's announcements. | Live |
| Review the belt and the distribution of crates | Counted in the logs of 25 November to 1 December, then of 17 to 28 December: crates never run short, those of Rare tier and up do. The belt keeps its pace; from three players on, Basic Boxes give their place to them, twice as many at eight. The grand rush alone doubles the pace. | Live |
| UI clipping and large currency values | Values from K to Qi, every purchase shown with its price. | Live |
| Signature moment: escaping with a valuable stolen item | The real model over the thief's head under sentry fire (see 3.1). | Live |

**7. Mobile, desktop and technical performance**

| Scope item | What changed | Status |
|---|---|---|
| Ease of aiming and shooting on mobile | Aim locks onto the nearest target in front; one tap, one shot. | Not yet checked on a handset |
| Mobile players can rob and defend | Same pad and same verbs on both platforms. | Not yet checked on a handset |
| Essential UI readable on small screens | Phone layout checked by forcing it on desktop. | Not yet checked on a handset |
| 60 FPS desktop and 30 FPS mobile, recorded against devices and player counts | Every client reports its frame rate each minute with its platform and the players present. Desktop at the 9 December playtest, up to 10 players: per-player medians from 30 to 116, machines unknown. Mobile: no figure yet. | Desktop measured; mobile to measure |

**V1 sign-off checklist**

| Question | Where it stands |
|---|---|
| A new player understands what to do within 10 seconds | Welcome card, BUILD HERE and the guided steps are live. To measure at the next playtest. |
| A base earning within the first minute | 11 to 49 seconds from base to first shelved item for six of nine new players on 25 November. To measure again. |
| Understands how to earn more and expand | Next-goal plate, prestige screen, sell and swap. To confirm at the playtest. |
| Can compete with established players | Newcomer protection, the boss crate for a tenth of its life, the second storey at 200,000. To confirm at the playtest. |
| Enjoyable when nobody else is online | Asynchronous robbing and the boss work solo. To confirm at the playtest. |
| A compelling reason to return tomorrow | Offline income, the welcome-back screen, the grand rush, the seven-day rewards. Return rate: TBD, from the program dashboard. |
| Stable, readable and easy on desktop and mobile | Desktop: yes, in the builds we played. Mobile: not checked on a handset since November. |

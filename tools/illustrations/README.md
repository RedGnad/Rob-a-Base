# The welcome card's pictures

The four pictures of the welcome card (`src/client/welcome.tsx`) are photographs of the game, staged
in the local preview and shot with the Explorer's free camera, world only. Nothing here ships: the
deploy leaves `tools/` out, and the card reads the sixteen files this folder builds into `assets/ui/`.

| Picture | What is staged | Script |
| --- | --- | --- |
| 1 Build a base | a three-storey demonstration base seen from the street | `shoot.py` |
| 2 Collect loot | a crate passing on the belt under its price | `shoot.py` (a run of frames, pick one) |
| 3 Earn coins | the owner's ground floor: income labels and the waiting coin over each piece | `shoot_earn.py` |
| 4 Rob the others | a character who is nobody's avatar, a piece over the head, under a neighbour's sign | `shoot.py` |

## Shooting them again

1. Copy the local server's storage aside (`node_modules/@dcl/sdk-commands/.runtime-data/server-storage.json`).
   Put the copy back when done.
2. Pictures 1, 2 and 4: `python3 prepare_studio.py <copy>`, add the stage
   (`stage-thief.ts.txt` as `src/client/studio.ts`, `stage-thief.index.patch` on `src/index.ts`),
   start the preview with `npm run start -- --mcp --skip-auth-screen true`, then
   `python3 shoot.py <output folder> festive`.
3. Picture 3: `python3 prepare_studio.py <copy> own` (only an owner sees the waiting coins), restart
   the preview, then `python3 shoot_earn.py <output folder> festive`.
4. The same again with `FESTIVE = false` (`src/shared/festive.ts`) and the set name `plain`.
5. Copy the chosen frames to `source/festive/` and `source/plain/` under the four names, then
   `python3 build-welcome-pictures.py`.
6. Remove the stage from `src/` before any commit. It is never shipped.

Check every frame before keeping it: no player's name or avatar may appear on a picture.

## Why two files per picture

The desktop Explorer darkens a UI texture (a file value `v` shows as about `v^2.2`), a phone shows
it as it is. Measured on 3 Dec 2026, numbers in `build-welcome-pictures.py`. The phone gets the
frame as shot, the desktop gets the `-desktop` file, encoded once more so the client's curve lands
it where the world is.

# Refactor plan

Starting point: tag `checkpoint1` (211 tests pass). The game should look, play and load exactly the same after every step.

## What the code looked like at the start

- 84 source files, about 11,400 lines. Most are small and do one job.
- `src/main.ts` is the exception: 1,781 lines and 96 functions that share 74 changing top-level variables. `frame` touches 40 of them, `sim` 27 and `rebuild` 18. No test runs it.
- "square" is the old codename for what is now the only engine. It appears in 27 source and test files.

## Steps

Each step is its own commit, so any one of them can be undone.

1. **Safety net. Done.** `npm run play-check` plays the real game 34 times and compares it with a recording. `npm run level-check` does the same for every level's physics and ink.
2. **One copy of each level. Done.** The saved versions won. They are in `levels/`, used by the game, the tests, the local editor and the script that sets up a server.
3. **Split `main.ts`. Done.** `main.ts` went from 1,781 lines to about 250, and 32 values are shared instead of 74. They are together in `src/game/state.ts`. The pieces are in `src/game/`, moved one at a time, least tangled first:
   1. controller setup, help text and HUD
   2. ink style, look and character loading
   3. particles, wake and other effects
   4. shots, bombs and damage
   5. enemies, ambushers and drains
   6. level building, exits and launch pads
   7. camera and view turning
   8. the main loop, which is what stays in `main.ts`
4. **Rename "square". Done.** The names are now plain, such as `Room` for `SquareCourse`. The `square` flag in saved levels stays, so existing level files keep loading.
5. **Tidy up. Done.** Code lines are at most 140 characters; only long texts, drawings and shader code go over. The block editor's four small pictures are now in `src/corner-preview.ts`, and the poses Render Lab plays are in `src/render-lab-poses.ts`.

## Checks after every step

All tests, the type-check, the build, `npm run level-check` and `npm run play-check`. Playtest after steps 3 and 5.

## Not part of this

New features, balance changes, look changes and level edits. Bugs found on the way are listed and fixed separately.

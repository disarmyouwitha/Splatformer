# Refactor plan

Starting point: tag `checkpoint1` (211 tests pass). The game should look, play and load exactly the same after every step.

## What the code looks like now

- 84 source files, about 11,400 lines. Most are small and do one job.
- `src/main.ts` is the exception: 1,781 lines and 96 functions that share 74 changing top-level variables. `frame` touches 40 of them, `sim` 27 and `rebuild` 18. No test runs it.
- Levels live in two places: built into `src/maps.ts`, and as files on the server. Ink Canal, Undercover Foundry and Four Corners differ between the two. If the level files fail to load, players silently get the older built-in versions.
- "square" is the old codename for what is now the only engine. It appears in 27 source and test files.

## Steps

Each step is its own commit, so any one of them can be undone.

1. **Safety net.** Put the level comparison check in the repo. Add a scripted run of the real game with fixed timing and randomness, recording positions, health, ink and enemies. This comes first because nothing tests `main.ts` today.
2. **One copy of each level.** Move the levels into files that both the game and the server start from. Needs a decision: which version wins for the three that differ.
3. **Split `main.ts`**, one piece at a time, least tangled first:
   1. controller setup, help text and HUD
   2. ink style, look and character loading
   3. particles, wake and other effects
   4. shots, bombs and damage
   5. enemies, ambushers and drains
   6. level building, exits and launch pads
   7. camera and view turning
   8. the main loop, which is what stays in `main.ts`
4. **Rename "square"** to plain names, such as `SquareCourse` to `Room`. The `square` flag in saved levels stays, so existing level files keep loading.
5. **Tidy up.** Break up the very long lines and simplify what the split exposes in `corner-editor.ts` and `render-lab.ts`.

## Checks after every step

All tests, the type-check, the build, the level comparison (26 cases) and the scripted game run from step 1. Playtest after steps 3 and 5.

## Not part of this

New features, balance changes, look changes and level edits. Bugs found on the way are listed and fixed separately.

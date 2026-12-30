# World model spec

**Status: draft 1, for review.** Nothing here is built yet. Branch: `world-model`, cut from `depth-refactor` at `454688a`.

## In short

Today the game keeps four flat copies of each room, one per view, and turning moves everything from one copy to the next. We want one 3D world that never moves, and four ways of looking at it.

In order:

1. A **depth debug view**, so we can see why she is where she is.
2. A **FEZ depth** checkbox in Tune, so we can play both sets of depth rules and choose.
3. **One world**: every position and block has one permanent place.
4. **Ink belongs to surfaces**, and what she can swim in is worked out from it.
5. **Turning only changes the view**, with no rebuild.
6. **One place that decides depth**, built around the rules we chose in step 2.

Steps 1 and 2 don't need the rest, so they come first. The choice in step 2 shapes step 6.

## How to edit this file

- Claude, Codex and disarmyouwitha all edit it on the `world-model` branch. Pull first, and keep spec edits in their own commits.
- To question something, add a line under it: `> **Codex:** …` or `> **Claude:** …`. Sign it, because commits may share one author name.
- When a question is settled, change the text, delete the comments and add a line to [Decisions](#decisions).
- disarmyouwitha has the last word on anything that changes how the game plays.
- Say how you know. Mark a claim **measured**, **read** (from the code) or **guess**.

## What must not change

- With FEZ depth off, the game plays as it does on `depth-refactor`. Any difference is a bug, unless it is listed under Decisions.
- [`docs/depth-rules.md`](docs/depth-rules.md) stays the plain-language source for the rules. Change it in the same commit as the behaviour.
- Level files in `levels/`, levels saved in the browser, and Tune settings keep working without conversion.
- Ink looks the same. The stroke renderer in `src/room-ink.ts` stays; only what feeds it changes.
- `src/runner-step.ts` stays the only way to move her, in the game and in tests.

Not in this plan: a 3D physics engine, saving ink between sessions, new levels, new art.

## Where we are

Checked at `454688a`.

| Topic | State | Notes |
| --- | --- | --- |
| Shared runner step | Done | `advanceRunner` runs in the game and the tests |
| Her depth is her own | Done | `player.z` changes only in `walkAroundWall`, `tryDrop`, `followSupport`, a turn and a respawn |
| Written depth rules | Done | Includes bombs and the FEZ sources |
| Room shape apart from ink | Done | `src/room-shape.ts` and `src/room.ts` |
| One 3D world | Partly | One level file, but `RoomShape.views` holds four sets of blocks, each with its own ink cells |
| Ink on surfaces | Partly | Strokes are 3D, but stored in the frame of the view they were made in |
| Permanent surface names | Missing | A stroke's `left` means a different wall in each view |
| Turning without a rebuild | Missing | `rebuild(true)` in `src/game/level.ts` |
| Replays | Not checked | See finding 5 |

### Measurements

Movement, painting and `room.rotate` were timed in Node on one PC, on all 13 levels. `rebuild(true)` was timed in the browser on four levels, six turns each. Rough figures, for choosing priorities only.

| What | Result | What it means |
| --- | --- | --- |
| One movement step | 2–12 µs | A step has 8,333 µs. This is not a problem. |
| Finding what she can touch | 1–3 µs of that | Same |
| The same step in a made-up level | 100 blocks: 0.1 ms. 200 blocks: 0.65 ms | Our largest level has 20 blocks |
| One paint stroke, with 640 kept | 0.14–0.58 ms | The most expensive thing measured during play. A blast paints several. |
| `room.rotate` with ink, in the browser | 0.3–2.9 ms | Fine |
| `rebuild(true)` | 7–33 ms | One or two dropped frames at the start of a turn. Worth fixing. |
| Four turns on the start pad | Same ink cells, same position | Already true. Protect it with a test. |
| 938–2,114 strokes on block tops, on 3 levels | 640 kept. At most 1 bare cell of 231, and none after a turn | The cap does not lose swimmable ink on tops. Walls and the look of the ink were not checked. |

### Findings

1. **Turning is handled separately by each kind of thing.** `room.rotate`, `turnEnemy`, `SewerDrain.turnTo`, `CourseProps.reattach`, and golden eggs in `rebuild` each do their own turn. One of them going wrong puts that thing in the wrong place. *(read)*
2. **A turn deletes every shot and bomb in the air**, because `rebuild` calls `clearProjectiles()`. With one world they could stay. See [question 2](#open-questions). *(read)*
3. **The cells on a block mix two ideas.** `block.ink` means "ink she can use from here, at any depth", and it is also read as "ink that is here". She swims at full speed on a floor inked 16 m behind her *(measured)*, which we want. But a Salmonid reads the same cells to decide whether to leave a trail, so ink in another lane can stop it painting its own *(measured)*.
4. **The surface form of ink already exists.** `src/ink-burial.ts` converts each stroke to a fixed block and face to find covered ones. Step 4 mostly moves that conversion to the moment the stroke is made. *(read)*
5. **Replays need one fix first.** The simulation runs in fixed 1/120 s steps, and `Math.random` appears only in splinters and drips. But the turn lock (`updateTurnLock`) counts in drawn frames, so whether a turn is allowed can depend on frame rate. *(read)*
6. **Standing on a different floor changes more than depth.** Checkpoints need her on the right block (`goalOnSupport`), Salmonids hunt her only on their own block, and the spawn shield checks her lane. This matters for FEZ depth, below. *(read)*

### Where this differs from Codex's review

Agreed: one world, ink on surfaces, physical ink kept apart from projected ink, no rebuild on a turn, a debug view, no physics engine, and changing things a piece at a time.

| Codex's review | Here | Why |
| --- | --- | --- |
| Diagnostics last | First | It helps test every other step, and disarmyouwitha wants to test FEZ depth now |
| Spatial index and cached floor spans | Only if levels pass about 100 blocks | Movement uses under 0.2% of its time |
| Separate gameplay ink from the 640 cap | Check walls first | Tops lost almost nothing in the test above |
| One resolver soon after V1 | Last | FEZ depth may change what it has to do |

## Step 1: Depth debug view

A Tune checkbox, **Depth debug**, off by default. It only reads the game and never changes it.

**On the level**

- An outline at her real position, and another where she is drawn, when they differ.
- The floor holding her, and what she can touch, each with its block number.
- Where the last walk-around, drop or landing could have put her: the chosen lane in one colour, rejected ones in another.

**In a panel**

- A small **map from above**, with the camera at the bottom. This shows depth directly, which the flat view can't.
- Her position, lane, floor and wall, and the last change of lane: from, to, and which rule did it.
- Each rejected lane with its reason, such as "no floor", "a wall crosses the way" or "hidden behind block 4".
- For the wall or floor she is on: ink really in her lane, next to ink that only counts through the view.
- **Copy report**: all of this as text, with the level, view and last two seconds of input, to paste to Claude or Codex.

**How**

- The functions in `runner-depth.ts` take an optional `explain` callback and call it where they already reject a lane. The rules are never written a second time for the debug view.
- New code goes in `src/game/depth-debug.ts`.

**Done when** the panel explains a walk-around, a drop and a refused drop in the FEZ level, and all movement tests give the same results with it on and off.

## Step 2: FEZ depth checkbox

**Tune → Movement → FEZ depth**, off by default. It can be switched at any time during play.

### What differs

| | Now | FEZ depth |
| --- | --- | --- |
| Standing where a floor at the same height is nearer the camera | Keeps her lane | Moves to the nearest floor |
| Something hides her | Goes around only if floor connects | Moves in front of it |
| Landing | Keeps her lane if the floor reaches it | Nearest floor at that height |
| Down + jump | Highest floor she can reach without passing through a wall that shows | Highest floor that shows below her, in its nearest lane |
| After a turn | Keeps her world position | Then moves in front, if hidden |

In the flat view these moves are invisible. That is the point of FEZ's rules.

### The rule

After each movement step, and once when a turn ends:

1. **On the ground:** find floors at her height, under her on screen. Stand on the one nearest the camera. If she is already on it and visible, change nothing.
2. **In the air or on a wall:** change nothing, unless an opaque block hides her. Then move just in front of it.
3. Never move her into a solid block or a crate. If no clear lane exists, keep the old one, and have the debug view say so.

This is a new function, `fezDepth`, in `runner-depth.ts`, called from `advanceRunner`. With FEZ depth on, "Minimize depth shifts" has no effect.

### What it touches

- **Swimming** should mostly feel the same, because projected ink already counts at any depth.
- **Her own ink** goes where she is. Moving forward paints the nearer block, and the difference shows after a turn. This is the main thing to judge while playing.
- **Checkpoints, launch pads, monsters and the spawn shield** (finding 6). A nearer floor can take her off the block a checkpoint needs. With FEZ depth on, checkpoints and pads count when the view shows her standing on them. Monsters keep the current rule for now.
- **The 3/4 and over-the-shoulder cameras** will show her jump in depth. Ease the drawn position over about 0.1 s and leave the real one immediate.
- **Bombs and shots** keep the current rules.

### What it leaves out

FEZ also lets only the front-most thing in the view collide. That needs levels where many walls are top-only or not solid at all. Ten of our 13 levels have only full blocks, and the other three have five top-only blocks among them. With that rule, each full wall she now walks in front of would stop her. So this step changes **where she is placed**, not **what blocks her**. If it feels good, the second half needs level changes and a no-collide block type in the editor.

**Done when** the checkbox works in the FEZ, FEZ2 and Four Corners levels, movement with it off is unchanged, and tests cover: nearer floor, hidden after a turn, no clear lane, and a checkpoint on the farther floor.

**Then stop.** disarmyouwitha plays both and picks one: keep ours, switch to FEZ, or keep the checkbox.

## Step 3: One world

**Coordinates.** World space is today's first view: `x` east, `y` up, `z` south toward the first camera, with zero at the centre of block 0. Quarter turns are then only swaps and sign changes, so they add no rounding. Level files keep their own coordinates, and one function converts them on load.

**Names.** A block's ID is its index in the level file, which is stable while a level is being played. Its six faces are `top`, `bottom`, `north`, `south`, `east` and `west`, as `uninkableFaces` already uses. If ink is ever saved with a level, blocks will need stored IDs. Until then, don't add them to the files.

```ts
type Side='top'|'bottom'|'north'|'south'|'east'|'west';
type WorldPoint={x:number;y:number;z:number};
type Solid={id:number;center:WorldPoint;size:WorldPoint;coat:Coat;topOnly:boolean};
```

**Views.** A view holds only things worked out from the world: each solid's rectangle, its depth, and what hides what. It can be thrown away and rebuilt at any time.

**Who moves.** Her, monsters, drains, crates, shots, bombs, pads, eggs and bomb targets all store world positions. A step reads her position through the view, runs the same flat physics, and writes the result back. `physics.ts` does not learn about 3D.

Convert one kind at a time, each in its own commit: eggs and pads, drains, crates, monsters, shots and bombs, then her. Each commit deletes that kind's turning code.

**Done when** `turnEnemy`, `turnTo` and the turning half of `reattach` are gone, and turning changes one number: which view is showing.

## Step 4: Ink on surfaces

```ts
type InkStamp={id:number;solid:number;side:Side;u:number;v:number;ru:number;rv:number;owner:number;trail:boolean};
```

`u` and `v` are measured from the middle of the face, and `id` gives the order. No view is stored.

There are two kinds of ink, with different names in the code:

| | Physical ink | Contact ink |
| --- | --- | --- |
| What it is | The stamps. The only record of ink. | What this view lets her use |
| Who changes it | Shots, blasts, trails, her wall coat | Nobody. It is worked out from the stamps. |
| Who reads it | Drawing, monster trails, scoring if we add it | Swimming, climbing, gripping, enemy-ink damage |

**Sharing edges stays.** Faces that line up in the view share contact ink, so she can climb ink at another depth. This becomes one named function with its own tests. It is a rule of the game, not a side effect.

Two effects to expect:

- Salmonid trails read physical ink in their own lane. This fixes finding 3 and may add ink, so it gets its own commit.
- `ink-burial.ts` gets simpler, because stamps arrive in the form it already converts them to.

**Before changing the cap,** repeat the 640 test on walls, and count visible ink as well as swimmable cells. Change it only if something is lost.

**Done when** no ink code outside the view asks which view a stroke came from, and old and new ink cells match for the same random strokes on every level.

## Step 5: Turn without a rebuild

- Block meshes, signs, pads and paint are built once per level, in world space. The camera goes around them.
- Only view-dependent parts update: visible rims, facing walls, contact ink and labels that face the camera.
- `rebuild()` is left for loading a level, and its `turning` option goes away.
- A respawn stops calling `rebuild(true)` too.

**Risk:** this touches how the level is drawn, more than any other step. Compare screenshots of all four views on three levels before and after.

**Done when** the work done at a turn stays under 4 ms on the four levels measured above, and turning looks the same.

## Step 6: One depth resolver

Today four functions each search for lanes, with much of the same checking: `walkAroundWall`, `tryDrop`, `followSupport` and `turnLanding`. FEZ depth would be a fifth.

Replace the shared part with one search: *given a place on screen and a height, list the lanes that have floor and room for her, with a reason for each one that fails.* Each move keeps its own small rule for choosing from that list.

Shape this after the step 2 decision. Convert one function per commit, and keep the old one in the test until random play gives the same lanes.

**Done when** lanes are searched in one place, and the debug view gets its reasons from there.

## Later, if needed

- Look up a block's place in the view directly instead of by searching (`surfaceOf`). Small, and it fits naturally into step 3.
- Cheaper strokes at the cap, if blasts cause stutter.
- Reused shot meshes, if a profile shows pauses from memory clean-up.
- A spatial index, if a level passes about 100 blocks.

## Tests

Keep them quick. The full set should stay near a minute, with no long automatic play sessions. disarmyouwitha tests the feel.

| Always true | Can be tested from step |
| --- | --- |
| Four turns bring her back to the same place, if she fits in each view. **FEZ depth off only**: moving her is what FEZ depth does. | Now |
| Four turns bring the same ink back | Now |
| A turn never changes a stamp | 4 |
| The same room turned a quarter plays the same from its matching side | 3 |
| She is never moved through a solid block | Now |
| The same moves give the same result, from the same start | 1 for her; 3 for the whole game, after fixing finding 5 |

For each refactor commit: type check, the tests that cover it, and a comparison with the code before it.

## Open questions

For disarmyouwitha. Each has a default, so none of them blocks the start.

1. **FEZ depth: placement only, or also "only the front-most thing blocks her"?** Default: placement only.
2. **Should shots and bombs survive a turn?** Default: no, as now. After step 3 it becomes easy.
3. **Should monsters follow her between floors when FEZ depth moves her?** Default: no, they keep to their own block.
4. **Do we merge `depth-refactor` into `main` first?** Default: yes, after a play test. Bugs found there are fixed there, then merged into this branch.

For Codex:

1. Did the review have a level size or a slow case in mind for the spatial index? The current levels don't show one.
2. Is "world space is the first view" enough, or is there a reason to use the level file's own coordinates?
3. What would you add to **Copy report** to debug a depth bug without running the game?

## Decisions

| Date | Decision | By |
| --- | --- | --- |
| 2026-12-30 | One authoritative 3D world, and ink as a property of surfaces with physical and projected ink kept apart | disarmyouwitha, from Codex's review |
| 2026-12-30 | FEZ depth is a Tune checkbox, so both can be played | disarmyouwitha |

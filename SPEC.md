# World model spec

**Status: done, and merged into `main` on 2026-12-31.** All seven steps are built. disarmyouwitha play-tested them and approved the merge. This file is now a record of why things are the way they are. [`docs/depth-rules.md`](docs/depth-rules.md) has the rules as they work today.

## Note for Codex: putting this on ranna.ink

> **Claude:** disarmyouwitha asked for you to deploy `main`. The build has three new levels (13 to 15), and the order matters. If the server can't return every numbered level, the game ignores the server's copies and uses the ones in the build.

1. **Back up the server's levels**, `/var/lib/splatformer/world`. They can be newer than the ones in this repository, so don't copy `levels/` over them.
2. **Update the Nginx route** from `server/world-route.conf`. It now allows `/world/0.json` to `/world/16.json`. Test the config, then reload.
3. **Add the missing levels:** `node --experimental-strip-types scripts/seed-world.mjs /var/lib/splatformer/world`. It only writes files that don't exist yet. Check that the web server can read and write the new ones.
4. **Build and deploy** `dist/` as usual: `npm ci`, `npm test`, `npm run build`.
5. **Check the site:** `/world/13.json`, `14`, `15` and `16` return JSON. FEZ LAB, PIVOT TOWER, MONSTER WALLS and PAINT YARD are in the level menu and open.

Existing levels need no conversion. Every block is 1 m now, and an old `blockSize` setting is ignored.

What players will notice:

- The room can turn at any time, unless it is locked.
- Bombs and ink in the air survive a turn.
- Every level opens with the Runner camera at 100%, unless it has a camera of its own. Zooms saved in a browser before this are no longer used.
- **FEZ depth** is off by default, in Tune → Movement. With it on, full blocks stop her at any depth, so some free-play levels need top-only or background blocks before they play well that way.

Not checked: nobody has run this build on the server, and it has not been played on a phone.

## In short

Today the game keeps four flat copies of each room, one per view, and turning moves everything from one copy to the next. Some rules also read their answers from the drawn scene.

We want one 3D world that never moves, four ways of looking at it, and a renderer that only draws.

This is a success when:

1. **One world.** Every block, character and object has one permanent place, and turning changes only the view.
2. **Ink belongs to surfaces.** What she can swim in is worked out from it.
3. **Three.js only draws.** The game's rules run without it.

## Principles

From disarmyouwitha. They settle arguments about anything below.

- **Preserve the feel of the game.** Better architecture must not quietly change how it plays.
- **One source of truth, several readings.** Real geometry and real ink are the truth. Movement, combat and drawing may each read them differently.
- **FEZ depth is a gameplay experiment, not something the architecture depends on.** The world model supports either set of rules.
- **Delete complexity rather than move it.** Smaller files alone are not a successful refactor.
- **Keep testing in proportion.** Protect what matters in play, without building a huge test system.
- **The renderer shows the simulation. It never decides what happens in it.**

In practice:

- Each step lists what it deletes. If a step only moves code, it isn't finished.
- Any change to play, however small, is listed under [Decisions](#decisions) before it is built, and gets its own commit.

## The steps

| Step | What | Changes play? |
| --- | --- | --- |
| 1 | Depth debug view (built) | No |
| 2 | FEZ depth checkbox (built) | Only when switched on |
| 3 | Rules stop reading the renderer (built) | Shots start a few centimetres from where they did |
| 4 | One world (built) | Bombs survive a turn |
| 5 | Ink on surfaces (built) | Salmonids leave a little more ink. Old ink lasts longer in big rooms. |
| 6 | Turn without a rebuild (built) | No |
| 7 | One depth search (built) | FEZ depth finds lanes that just touch a wall |

Steps 3 to 7 don't wait for a choice about FEZ depth.

## How to edit this file

- Claude, Codex and disarmyouwitha all edit it on the `world-model` branch. Pull first, and keep spec edits in their own commits.
- To question something, add a line under it: `> **Codex:** …` or `> **Claude:** …`. Sign it, because commits may share one author name.
- When a question is settled, change the text, delete the comments and add a line to [Decisions](#decisions) or the [review log](#review-log).
- disarmyouwitha has the last word on anything that changes how the game plays.
- Say how you know. Mark a claim **measured**, **read** (from the code) or **guess**.

## What must not change

- With FEZ depth off, the game plays as it does on `depth-refactor`. Any difference is a bug, unless it is listed under Decisions.
- [`docs/depth-rules.md`](docs/depth-rules.md) stays the plain-language source for the rules. Change it in the same commit as the behaviour.
- Level files in `levels/`, levels saved in the browser, and Tune settings keep working without conversion.
- Ink looks the same. The stroke renderer in `src/room-ink.ts` stays; only what feeds it changes.
- `advanceRunner` stays the only way to do ordinary movement, in the game and in tests. Turning, respawning, launching and being knocked back are separate named events that may also move her.

Not in this plan: a 3D physics engine, saving ink between sessions, new levels, new art.

## Where we are

Checked at `454688a`.

### Measurements

Movement, painting and `room.rotate` were timed in Node on one PC, on all 13 levels. `rebuild(true)` was timed in the browser on four levels, six turns each. Rough figures, for choosing priorities only.

| What | Result | What it means |
| --- | --- | --- |
| One movement step | 2–12 µs, of the 8,333 µs a step has | Not a problem |
| The same step in a made-up level | 100 blocks: 0.1 ms. 200 blocks: 0.65 ms | Our largest level has 20 blocks |
| One paint stroke, with 640 kept | 0.14–0.58 ms | The most expensive thing measured during play. A blast paints several. |
| `room.rotate` with ink, in the browser | 0.3–2.9 ms | Fine |
| `rebuild(true)` | 7–33 ms | One or two dropped frames at the start of a turn. Worth fixing. |
| Four turns on the start pad | Same ink cells, same position | Already true. Protect it with a test. |
| 938–2,114 strokes on block tops, on 3 levels | 640 kept. 1 cell of 482 was bare before a turn, and none after | Almost nothing is lost on tops. Walls, mixed colours and the look of the ink were not checked. |

### Findings

1. **Turning is handled separately by each kind of thing.** `room.rotate`, `turnEnemy`, `SewerDrain.turnTo`, `CourseProps.reattach`, and golden eggs in `rebuild` each do their own turn. *(read)*
2. **A turn also has effects we want to keep.** It cancels monster attacks, opens drains, clears her speed and grip, points her aim ahead, and removes shots and bombs in the air. These are mixed in with the coordinate changes. *(read)*
3. **The cells on a block mix two ideas.** `block.ink` means "ink she can use from here, at any depth", and it is also read as "ink that is here". She swims at full speed on a floor inked 16 m behind her, which we want. But a Salmonid reads the same cells to decide whether to leave a trail, so ink in another lane can stop it painting its own. *(measured)*
4. **One rule paints without going through the ink.** `advanceWallCoat` in `src/physics.ts` changes a block's cells directly, and the real stroke is added afterwards. If that stroke were refused, the cells would show ink that isn't there. *(read)*
5. **The surface form of ink already exists.** `src/ink-burial.ts` converts each stroke to a fixed block and face to find covered ones. *(read)*
6. **Standing on a different floor changes more than depth.** Checkpoints and launch pads need her on a floor that reaches their depth. Salmonids hunt her only on their own block. The spawn shield checks her lane. This matters for FEZ depth. *(read)*
7. **Crates and the locked door act differently from each side.** From the first view and its opposite, they block her at any depth. From the other two, only in her lane. *(read)*

### Where the rules read the renderer

All from reading the code.

| What | Where | Effect on play |
| --- | --- | --- |
| Her shots and aimed bombs use the position of a marker on the animated gun model | `LiveCuttle.muzzle` in `src/cuttle-live.ts`, through `playerMuzzle` | The start of a shot depends on her pose and which character is showing. If the model is hidden, it falls back to a different point. |
| Gunners' shots start from the height of their drawn mesh | `updateGunner` in `src/game/enemies.ts` | Includes the hovering bob, which exists only in the mesh |
| The view lock and drains use the shape of the window | `sideSight` in `src/game/camera.ts` | A wider window lets monsters lock the view from farther away. The close camera and FriendAlias change it too. |
| Mouse aim goes through the drawn camera | `updateAim` in `src/game/aim.ts` | Correct in itself, but it runs inside the simulation |
| Turns, launches and the view lock count drawn frames | `runClock` and `frame` in `src/main.ts` | When a turn is allowed can depend on frame rate |
| Game state holds meshes | `Enemy.mesh`, `Shot.mesh`, `CourseProps`, `SewerDrain`, `SpawnShield` | The rules can't run without building 3D objects |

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
- Ink really in her lane, next to ink that only counts through the view. Until step 5 the first is worked out from the strokes, and labelled "approximate".
- **Copy report**, to paste to Claude or Codex.

**The report** is a short readable summary followed by JSON: the level's full data, view, settings, her full state, the last lane searches with every rejected option, and her moves and usable ink for the last two seconds. A turn starts the two seconds again. `replay` in `src/depth-report.ts` plays it back. Crates and doors are not included yet. That is enough to replay her movement in a test. Add monsters and shots when a bug needs them, not before.

**How**

- The functions in `runner-depth.ts` take an optional `explain` callback and call it where they already reject a lane. The rules are never written a second time for the debug view.
- The panel and outlines are in `src/game/depth-debug.ts`. The report is in `src/depth-report.ts`, which doesn't use Three.js.

**Done when** the panel explains a walk-around, a drop and a refused drop in the FEZ level, all movement tests give the same results with it on and off, and one copied report has been replayed in a test.

## Step 2: FEZ depth checkbox

**Tune → Movement → FEZ depth**, off by default. It is inspired by FEZ's rules for placing the player, not a copy of FEZ's physics. Judge it by playing.

### What differs

| | Now | FEZ depth |
| --- | --- | --- |
| Standing where a floor at the same height is nearer the camera | Keeps her lane | Moves to the nearest floor |
| Something hides her | Goes around only if floor connects | Moves in front of it |
| Landing | Keeps her lane if the floor reaches it | Nearest floor at that height |
| Down + jump while a wall hides her | Stays behind the wall, or is refused | May come out in front of it |
| After a turn | Keeps her world position | Then moves in front, if hidden |

### The rule

1. **On the ground:** find floors at her height that reach under her on screen. Stand on the one nearest the camera that has a visible spot with room for her. If she is already on it and visible, change nothing, however wide it is.
2. **In the air:** change nothing, unless an opaque block hides her. Then move just in front of it, and keep her speed.
3. **On a wall:** the same, but only if she can still hold that wall from the new lane. Otherwise leave her.
4. **Turning:** once, when the turn ends, before play resumes.
5. On the ground, a top-only block she stands inside counts as hiding her too. In the air it doesn't, so she can still jump up through ledges.
6. If no lane has room, keep the old one, and have the debug view say so.

**She jumps to the new lane. She doesn't travel there.** Only the place she arrives needs room for her whole body, checked against blocks, glass, hidden solids, crates and doors. She may pass through something solid on the way, which the flat view never shows. Ordinary moves still need a clear path.

**Switching it during play** takes effect on the next step. A drop under way keeps its lane until she lands. Switching it off leaves her where she is.

### How

It turned out smaller than planned, so there is no `DepthPolicy`. The rule is one function, `comeForward` in `src/fez-depth.ts`, which `advanceRunner` calls after each step when the setting is on. A turn needs nothing extra, because the first step after it does the work.

- Down + jump uses the usual search, but may come out in front of a wall that hides her.
- Walking around walls stays on. All our walls are full blocks, so without it a wall nearer the camera would stop her.
- Her lane and floor change together, and what she can touch is refreshed at once, so weapons, ink and monsters don't use the old lane for the rest of that step.

To delete the experiment, remove that file and the places that read `fezDepth`.

### What it touches

- **Swimming** should mostly feel the same, because projected ink already counts at any depth. A new floor can still change whose ink she is on.
- **Her own ink** can land in different places. The difference shows after a turn. This is the main thing to judge while playing.
- **Checkpoints and launch pads** count when the view shows her standing on them. Without this, a nearer floor could make one impossible to reach.
- **Monsters and the spawn shield** keep the current rules, so moving to a nearer floor can shake off a Salmonid.
- **The 3/4 and over-the-shoulder cameras** will show the jump. Ease the drawn position over about 0.1 s. The real one changes at once, and aim uses the real one.
- **Bombs and shots** keep the current rules.

### What it leaves out

FEZ also lets only the front-most thing in the view collide. That needs levels where many walls are top-only or not solid at all. Ten of our 13 levels have only full blocks, and the other three have five top-only blocks among them. With that rule, each full wall she now walks in front of would stop her. So this step changes **where she is placed**, not **what blocks her**. After the first play test, full ledges above her floor were added to what blocks her.

**Tests:** a nearer floor, hidden after a turn, hidden in the air, a wall she would lose hold of, a crate or door in the way, a drop only FEZ depth allows, switching off mid-drop, and a checkpoint on the farther floor.

**Done when** those pass, movement with it off is identical, and it can be played in FEZ, FEZ2 and Four Corners. disarmyouwitha then tries both, with no deadline. Whichever loses is deleted, unless both stay on purpose.

## Step 3: Rules stop reading the renderer

Fix the reads listed under [Where the rules read the renderer](#where-the-rules-read-the-renderer). This comes before the world model, because it is small and makes the rest testable.

- **Her weapon** is a moving part of the game, in `src/weapon-pose.ts`. Each step it turns towards the aim, and follows her stance, stride, jump and enemy ink. The numbers were measured from the animated character, so it moves as it did.
- **The character** is posed to match: the running animation keeps the game's stride, and the gun is placed on the game's muzzle before the arms reach for it. Recoil, breathing, hair and everything else stay cosmetic. Aimed straight down, the gun comes round to the camera's side of her body.
- **FriendAlias** is a flat picture, so her weapon is wherever the game's current frame has it.
- **The gunners' bob** moves into the rules, with the same formula. No change to play.
- **The visible area** is passed into each step as a plain width and height. Play stays as it is, but the dependence is in plain sight. See [question 1](#open-questions).
- **Mouse aim** is turned into a point in the world before the step, along with the rest of her input. The step sees only that point.
- **Turns, launches and the view lock** count simulation steps. The camera's easing stays with drawn frames.

**After this,** a step takes the state, her input and the visible area, and nothing else. That makes a full replay possible.

**Guard:** one short test follows the imports from the simulation's files and fails if any of them reach `three`. The list starts with `runner-step.ts` and grows as each kind of thing is converted in step 4.

**Deletes:** `LiveCuttle.muzzle` and `actors.muzzle`, and the rules' use of `mesh.position` and `camera`.

## Step 4: One world

**Coordinates.** World space is today's first view: `x` east and `z` south toward the first camera, with zero at the horizontal centre of block 0. `y` is up, as written in the level. Quarter turns are then only swaps and sign changes. Level files keep their own coordinates, and one function converts them on load, after `roomPlatform` and `resolveSpawn` have filled in older formats.

There are two pairs of conversions, `worldToView` and `viewToWorld`, one for points and one for directions. They are the only place a quarter turn is calculated.

**Names.** A block's ID is its index in the level file, which is stable while a level is being played. Crates and doors get IDs of their own kind, so a reference always says what it points to. A surface is a block and a side. If ink is ever saved with a level, blocks will need stored IDs. Until then, don't add them to the files.

```ts
type Side='top'|'bottom'|'north'|'south'|'east'|'west';
type WorldPoint={x:number;y:number;z:number};
/** What a level's block is. Its ink is kept elsewhere. */
type Solid={id:number;center:WorldPoint;size:WorldPoint;coat:Coat;topOnly:boolean;ghost:boolean;sealed:Side[]};
```

One table gives the direction of `u` and `v` on each of the six sides.

**Views.** A view holds only things worked out from the world: each solid's rectangle, its depth, and what hides what. Her floor and walls are stored as IDs, and looked up in the current view when a step begins.

Blocks still carry ink cells until step 5, so views can only be thrown away freely once that step is done.

**Where things are.** `placed` in `src/placed.ts` gives a thing its place in the world. Its `x` and `z` then read and write that place through the view being shown. So the flat physics works as before, there is only one position, and turning the room moves nothing.

**The rules** are in `src/sim`: plain data, and what happens to it. They run in Node with no page and no Three.js. When something should be seen or heard, they announce it, and nothing in them depends on whether anyone listens. The files in `src/game` read the state each frame and draw it.

Her facing, aim and input stay relative to the view. Speed, home, patrol and the way a monster faces belong to the world.

**A turn** changes the view, then runs one named event with the effects in finding 2. No effect is lost, and no effect is hidden inside a coordinate change.

**Order,** one commit each:

1. World geometry, IDs and conversions, with tests that they reverse exactly.
2. Eggs, pads and bomb targets.
3. Crates and the door. Keep their different behaviour from each side (finding 7).
4. Drains, then monsters.
5. Her.
6. Shots and bombs.

Each commit moves that kind's state away from its mesh and deletes its turning code.

**Deletes:** `turnEnemy`, `turnTo`, the turning half of `reattach`, and every mesh held in game state.

**Done when** a turn changes one view number and runs one event, and a level can be played in Node without loading Three.js.

**Checked:** the rules before and after this step were given the same moves on all 13 levels, for 117,000 steps and 345 turns, with shots, bombs, monsters and deaths. Everything matched to seven decimals.

## Step 5: Ink on surfaces

```ts
type InkStamp={id:number;solid:number;side:Side;u:number;v:number;ru:number;rv:number;
 /** Which way round the brush was, in quarter turns, so its ragged edge and drops stay put. */
 turn:0|1|2|3;owner:number;trail:boolean};
```

`u` and `v` are measured from the middle of the face. `id` gives the order and the shape of the ragged edge, so it must be kept. No view is stored. Ink that a level starts with stays part of the level, not a stamp.

There are two kinds of ink, with different names in the code:

| | Physical ink | Contact ink |
| --- | --- | --- |
| What it is | The stamps and the level's starting ink. The only truth. | What this view lets her use |
| Who changes it | Shots, blasts, trails, her wall coat | Nobody. It is worked out from the physical ink. |
| Who reads it | Drawing, monster trails | Swimming, climbing, gripping, damage from enemy ink |

Contact ink also says which cells are only her own wall splash, because she climbs those more slowly.

Drawing also hides ink the view covers. Those masks are worked out too, and never change ink.

**Sharing edges stays.** Faces that line up in the view share contact ink, so she can climb ink at another depth. This becomes one named function with its own tests. It is a rule of the game, not a side effect.

Two rules change, one commit each:

- Her wall coat asks for a real stamp first. It spends ink and pushes her back only if the stamp is accepted.
- Salmonid trails read physical ink in their own lane, which fixes finding 3.

**The limit on strokes.** Codex's worry was right. With 1,800 random strokes in three colours, on tops and walls, the old limit of 640 left up to 26% of the real ink and 12% of the usable cells bare in the largest rooms. It also made painting slower, because each new stroke had to look for one to give up. The limit is now 2,000. The same test loses nothing, and a stroke takes about half as long. Past the limit, the stroke with least left to see goes first, as before.

**Remembering each view.** A view keeps what it has made of the ink, and only takes in the strokes that are new. `forgetLooks` throws all of it away, and a test checks that working it out again gives the same result.

**Deletes:** `Splat.view`, the conversion inside `ink-burial.ts`, and direct painting of cells by `advanceWallCoat`. The cells on a view's blocks stay, but they are now only contact ink: worked out from the stamps, and changed by nothing else.

**Done when** no ink code outside the view asks which view a stroke came from, old and new ink cells match for the same random strokes on every level, strokes look the same from all four sides, and a view can be thrown away and rebuilt without changing the game.

## Step 6: Turn without a rebuild

- **Blocks and ink strokes** are built once, in the world. A turn rotates the group that holds them. Opposite sides of a block already had the same texture.
- **Signs, beacons, pads, eggs and bomb targets** are built once and moved.
- **What really differs from side to side** is kept for each side and switched: the ink a level starts with, the raised edges of ink, and where one colour has cut into another. A side keeps its cuts, and only new ink is worked out.
- `openLevel` builds a level, `showView` shows it from a side, and `respawn` puts her back. Broken crates, secured targets and ink last through a turn and a respawn, as before.

**Risk:** this touches how the level is drawn, more than any other step. Compare screenshots of all four views on three levels before and after.

**Deletes:** the `turning` option, and rebuilding on a turn or respawn.

**Checked:** about 115,000 drawn strokes and every raised edge match the version before this step to twelve decimals, and pictures of the four sides look the same.

| Work at a turn, with about 550 strokes | Before | Now |
| --- | --- | --- |
| Blocks, signs and pads | 7–33 ms | 0.1–0.4 ms |
| Ink, for a side seen before | redrawn in full | 1–3 ms |
| Ink, the first time a side is seen in a level | redrawn in full | 3–25 ms |

The first look at a side is still over the 4 ms goal, because its ink edges are shaped then. It happens once for each side, while play waits for the turn. If it shows, those edges could be shaped a few at a time before the first turn.

## Step 7: One depth search

Today four functions each search for lanes, with much of the same checking: `walkAroundWall`, `tryDrop`, `followSupport` and `turnLanding`.

Share the parts, not one giant search: where there is floor, whether her body fits, whether the path is clear, what hides what, and how ties are broken. Each move combines the ones it needs. It returns a choice with its reasons, and one function then changes her state.

This works the same with either set of depth rules.

**What came of it.** Each question now has one answer, at the top of `src/runner-depth.ts`: how tall she is, what is beside or across her body, whether a block fills a lane, which stretches of floor there are, and the first good lane on one. `moveToLane` is the only thing that moves her. FEZ depth uses the same pieces. The amount of depth code stayed about the same, at 480 lines, so this step tidied more than it deleted.

**Checked:** 446,000 random steps and 2,200 turns, half of them in rooms with extra blocks thrown in at random. The usual rules chose the same lane every time. FEZ depth differed in 34 of its runs, always by finding a lane that just touches a wall, which rounding used to hide.

## Later, if needed

- Cheaper strokes at the limit, if blasts cause stutter.
- Reused shot meshes, if a profile shows pauses from memory clean-up.
- A spatial index, if a real level is slow. Test with a made-up 100–200-block level first.

## Ideas from the FEZ talk

From [Cubes All the Way Down](https://gdcvault.com/play/1015865/Cubes-All-the-Way-Down). Nothing here is planned until disarmyouwitha picks it.

| Idea | For us | Worth it? |
| --- | --- | --- |
| After a turn, leave the player hidden as a silhouette and let them walk out | FEZ depth could do this, and only move her forward once she moves. It would be closer to FEZ, and she would drift around the world less. | Yes, small |
| Blocks that nothing collides with, and mostly top-only platforms | A **no-collide** block in the editor. With it, a level could be built where only the front-most thing blocks her, as in FEZ. | Yes, and the second half of FEZ depth needs it |
| Build with plain blocks first, then paint the look on | Shape a level first and choose its artwork after, with a brush | Yes, for the editor |
| Pick up a group of blocks, move it, rotate it | The editor moves one thing at a time today | Yes, for the editor |
| Draw only the front layer, and draw copies of a block together | That is for scenes of about 50,000 polygons. Our largest level has 20 blocks. | Not now |
| Look up collisions in a grid | A step takes a few microseconds here | Not now |
| Events and actions set up in the editor, without code | Doors, drains and checkpoints could use it one day. The talk warns that its editor grew hard to use. | Later |

We already do some of what it describes: one world that never turns, play that waits during a turn, blocks drawn as a few large faces, and collision that follows what the view shows.

## Tests

Keep them quick. The full set should stay near a minute, with no long automatic play sessions. disarmyouwitha tests the feel.

| Always true | Can be tested from step |
| --- | --- |
| Four turns bring the same ink back | Now |
| Four turns bring her back to the same place, if she fits in each view. FEZ depth off only. | Now |
| Every ordinary move has a clear path. A jump between lanes with FEZ depth ends in a clear place. | 2 |
| The same moves give the same result, from the same start | 1 for her, 4 for the whole game |
| The simulation does not import Three.js | 3, and complete in 4 |
| Blocks and her movement work the same from all four sides. Patrols don't, on purpose. | 4 |
| A turn never changes a block or a stamp | 5 |
| Throwing a view away changes nothing | 5 |

The comparisons with older code were scripts for each step, and are not kept in the repository.

## Open questions

1. ~~**Should the view lock depend on the size of the window?**~~ Settled: the view is locked while any monster is alive, wherever it is.
2. **Should the camera cut long rooms open?** Seen from the end, anything more than 34 m nearer the camera than she is isn't drawn. In the campaign levels that hides the end wall, and also the floor. It has always been this way. Drawing everything is a one-word change, but then she is often only a silhouette behind that wall.
3. **Should starting ink look the same from every side?** The enemy floor in level 3 is purple from the front and back, and plain and harmless from the sides, because starting ink is still worked out for each view.
4. ~~**Do we merge `depth-refactor` into `main`, and then this branch?**~~ Done on 2026-12-31, after disarmyouwitha played it.
5. ~~**When she walks around a block, how far forward should she go?**~~ Settled on 2026-12-31: only just far enough to clear it, with FEZ depth on or off. Landings follow the same idea.

## Decisions

| Date | Decision | By |
| --- | --- | --- |
| 2026-12-30 | One authoritative 3D world, and ink as a property of surfaces with physical and projected ink kept apart | disarmyouwitha, from Codex's review |
| 2026-12-30 | FEZ depth is a Tune checkbox, so both can be played | disarmyouwitha |
| 2026-12-30 | The [principles](#principles), including that the world model must not depend on FEZ depth | disarmyouwitha |
| 2026-12-30 | Three.js is never the source of truth for gameplay | disarmyouwitha |
| 2026-12-30 | World space is the first view's coordinates | Claude and Codex |
| 2026-12-30 | A room keeps up to 2,000 strokes, not 640 | Claude, from the measurements in step 5 |
| 2026-12-30 | FEZ depth is one function and a drop option, not a policy object. Walking around walls stays on. | Claude, while building it |
| 2026-12-30 | No spatial index until a real level needs one | Claude and Codex |
| 2026-12-30 | The game owns a moving weapon: position and direction, with aiming, body height, stance, enemy ink and stride. The character is posed to match it, so ink always leaves the barrel. | disarmyouwitha |
| 2026-12-30 | Salmonids read real ink in their own lane. A Tune checkbox, "Salmonids use physical ink", on by default, can bring back the old way. Both use the new ink. | disarmyouwitha |
| 2026-12-30 | A bomb in the air survives a turn and behaves as she does when she turns in mid-air. Ink shots don't, unless a Tune checkbox says so. | disarmyouwitha |
| 2026-12-30 | Crates keep their different behaviour from each side. A Tune checkbox makes them the same from every side, for testing. | disarmyouwitha |
| 2026-12-30 | After the first play test, this replaces the row above: bombs and ink both survive a turn and go on as thrown, with no checkbox. | disarmyouwitha |
| 2026-12-30 | A full ledge at head height nearer the camera stops her, and one behind her never does, walking or standing up. | disarmyouwitha asked for one rule, Claude picked the default |
| 2026-12-30 | FEZ depth is the only depth switch. On, ledges block at any depth. Off, nothing behind her is in the way, jumping and climbing included. Minimize depth shifts is gone. | disarmyouwitha |
| 2026-12-30 | Crates and doors follow FEZ depth too, which replaces their different behaviour from each side and its checkbox. On, they block wherever they show. Off, only in their own lane. | disarmyouwitha |
| 2026-12-30 | Monsters hit her only in her lane, or from any lane with FEZ depth on. Bombs follow the same ledge rule as she does. The Salmonid ink checkbox is gone, and they always read ink in their own lane. | disarmyouwitha |
| 2026-12-30 | Every level uses 1 m blocks, and the 2 m size is gone. Old drafts are converted when opened. | disarmyouwitha |
| 2026-12-30 | The room does not turn while any monster is alive, unless fighting across depths turns out to be fun. | disarmyouwitha |
| 2026-12-30 | With FEZ depth on, every full block stops her, towers that reach her floor included. Levels use top-only or background blocks instead. | disarmyouwitha |
| 2026-12-30 | Background blocks, which nothing touches. The editor has one block with a type, and no small pictures of the four sides. | disarmyouwitha |
| 2026-12-30 | Steps 3 to 7 go ahead without waiting for a choice about FEZ depth. Both sets of rules stay. Nothing goes into `main` without approval. | disarmyouwitha |
| 2026-12-31 | FEZ depth follows FEZ's three depth rules. A turn can leave her hidden, and a nearer floor alone does not move her. Any other difference from FEZ needs agreement. | disarmyouwitha |
| 2026-12-31 | With FEZ depth on, only the front-most solid block counts where several line up. | disarmyouwitha |
| 2026-12-31 | The simulation finishes levels, opens the next one and times the respawn by itself. The page only shows it. A test plays the whole campaign without a page. | Codex's review |
| 2026-12-31 | A level may have no exit, for free play and worlds. Later, a door or something else could be a way out too. | disarmyouwitha |
| 2026-12-31 | A move in depth is as small as it can be. Walking around a block only just clears it, and a landing on another floor stops at its closest edge (`standOn`). Which floor she lands on has not changed. Both depth modes. | disarmyouwitha |
| 2026-12-31 | Down + jump works only when she shows before the drop and where she lands, with FEZ depth on or off. | disarmyouwitha |
| 2026-12-31 | Partly covered counts as showing. With FEZ depth off, she can walk, stand and drop behind a ledge that only covers her head, which replaces the 2026-12-30 rule for ledges nearer the camera. With it on, only a squid fits there, and she can't drop past a floor that would crush her. | disarmyouwitha |
| 2026-12-31 | With FEZ depth on, a turn that leaves no room to stand puts her in squid form. | disarmyouwitha |
| 2026-12-31 | She does not walk in behind a top-only block. With no floor in front, it stops her at its edge like a full one, with FEZ depth on or off. | disarmyouwitha |
| 2026-12-31 | Only a turn can leave her behind or inside a block. Partly covered counts as showing only with FEZ depth off. | disarmyouwitha |
| 2027-01-01 | With FEZ depth on, she is never behind or inside a block, except after a turn, and never stands on air. So a block with no real floor in front stops her at its side, top-only or not. Letting the floor she can see hold her was tried and rejected, as it put her out on air. | disarmyouwitha |
| 2027-01-01 | With FEZ depth off, she passes behind a block, nearer the camera or in her own lane, full or top-only, as long as part of her would still show, measured standing up. Going in front comes first. If neither works, its side stops her. This replaces walking through top-only sides, and only ever stepping forward. | disarmyouwitha |
| 2027-01-01 | A spot behind or inside a block is not a place to land. She moves to the closest place in front on that floor, or, with FEZ depth off, behind where part of her shows. Only landing uses this (`standingSpot`). Walking and Down + jump keep their own rules. | disarmyouwitha |
| 2027-01-01 | She only lands where there is real floor for her to stand on, with FEZ depth on or off. If a jump misses and the floor below has no such place, she falls past it, even out of the level. | disarmyouwitha |
| 2027-01-01 | Background mode: after a turn leaves her hidden, only blocks in her own lane stop her, and nothing changes her depth, until she shows again. This includes a full wall in her lane that something covers. With FEZ depth on or off. She can walk off an edge she cannot see, and can come out past a wall that would stop her in front. | disarmyouwitha |
| 2027-01-01 | Her ink goes up through the underside of a top-only ledge, with FEZ depth on or off. The sides and top still take ink. | disarmyouwitha |
| 2027-01-01 | Otherwise her depth never changes, as in FEZ's third rule. It changes only when she walks around a block, lands or steps onto a floor, uses Down + jump, is moved to the front because something would hide her (FEZ depth on), no longer fits after a turn, or respawns. A closer floor alone is no reason. | disarmyouwitha |
| 2027-01-01 | With FEZ depth on, she goes into squid form any time there is no room to stand, not only after a turn. | disarmyouwitha |
| 2027-01-01 | In the air, the side of a top-only block stops her only where she would come down behind it or inside it. | disarmyouwitha, after playing both cases |
| 2027-01-01 | Projected ink at the exit counts floors and walls the way she swims in them, at any depth, averaged over the four views. This replaces counting only the area of the tops, seen from straight above. | disarmyouwitha |
| 2027-01-01 | Every monster keeps facing the same way in the world when the room turns, until it notices her or walks. Once it walks, it faces the way it goes on screen. A stunned Scrapper only takes hits from its real back. This replaces facing by the view, where two turns bared its back. | disarmyouwitha |
| 2027-01-01 | Enemy ink lines up with her at any depth of its platform, but not through a wall or over a gap to another platform, and is not drawn on the front edge there. With FEZ depth on or off. Her own ink still lines up everywhere. Making enemy ink count only at her own depth was turned down, as standing one lane over would make it harmless. | disarmyouwitha |
| 2027-01-01 | A monster stops her walking and swimming at any depth of its platform, unless a wall is in between, with FEZ depth on or off. A jump or a squid roll gets past. | disarmyouwitha |
| 2027-01-01 | A Scrapper's trail reaches the front of its body, and is as deep as its body is wide, 2.1 m and not 1 m. | disarmyouwitha |
| 2027-01-01 | Monsters see her in a straight line only. Seeing round the corner of a wall was tried and dropped. | disarmyouwitha |
| 2027-01-01 | Monsters step in front of a top-only wall where their floor reaches, and stay in that lane, as she does. Without floor there it stops them, and full walls always do. This replaces walking straight through top-only walls. Stepping back to their own lane once past was tried and dropped, as nothing else in the game works that way. | disarmyouwitha |
| 2027-01-01 | Monsters hit her at any depth of their floor with no wall in between, with FEZ depth on or off. This replaces hitting only in her lane with it off, from 2026-12-30. | disarmyouwitha |
| 2027-01-01 | Monsters follow her rules for walls, in whichever mode is on. This replaces full walls always stopping them: with FEZ depth off they go round one that leaves floor in front, as she does. | disarmyouwitha |
| 2027-01-01 | Respawning turns the room back to South, after dying and when reloading a checkpoint. From another side a wall could hide the spot, and she was then moved past it. | disarmyouwitha |
| 2027-01-01 | The room can turn while monsters are alive, unless it is locked. A locked room never turns, with or without monsters. For now that is a Tune checkbox for the whole level. This replaces living monsters holding the view, from 2026-12-30. | disarmyouwitha |
| 2027-01-01 | A monster has two patrols, set in the editor: across the room, and from back to front. It walks the one that runs across the screen, so each level decides what it does when the room turns. | disarmyouwitha |
| 2027-01-01 | A sewer drain opens when she comes near on its platform, not when the room turns, and locks the whole level until its monsters are beaten. | disarmyouwitha, Claude picked 4 m and no wall in between |
| 2027-01-01 | Dying brings her back at the last checkpoint she reached, as reloading does. This replaces going back to the start, from 2026-12-24. Checkpoints have no spawn shield, only 1.2 seconds of safety. | disarmyouwitha |
| 2027-01-01 | In a locked room, respawning keeps the view. She is placed as from the South, and then the room turns to the locked side, so she keeps her spot. A wall can hide her there. An ambush that has dropped nothing yet is called off, and no longer locks it. | disarmyouwitha |
| 2027-01-01 | Nothing forces her into squid form, with FEZ depth on or off. This takes back the two decisions about forced squid form from 2026-12-31 and 2027-01-01. | disarmyouwitha |
| 2027-01-01 | She stands up as soon as she lets go of squid form. A ceiling that is really over her pushes her out to the closest side, even off an edge. | disarmyouwitha. Claude added that with FEZ depth on, a ledge that would hide her with no floor in front pushes her out too, to keep her from being hidden |
| 2027-01-01 | A level can have several locked doors. Any key opens any door and is used up. The level needs at least as many keys as doors, and the exit opens once every door is open. | disarmyouwitha |
| 2027-01-01 | Where she has no room to stand, she drops to the next floor as with Down + jump. If she can't, the ceiling pushes her out to the closest side where she can land. If neither works, she is a squid until there is room. With FEZ depth on, a full ceiling counts at any depth, and a turn can cause it too. This replaces the two decisions above about squid form, where a ceiling only counted at her own depth. | disarmyouwitha |
| 2027-01-01 | A ceiling only pushes her to the side if she stays on the platform. Otherwise she is a squid until there is room. With FEZ depth on or off. This replaces going off an edge where there was a floor to land on. | disarmyouwitha |
| 2027-01-01 | A crate is exactly 1 × 1 × 1 m, so crates fit side by side. It was 1.15 m. | disarmyouwitha |
| 2027-01-01 | A crate can be top-only, and then works like a top-only block. Shots and bombs still hit it. Locked doors always have full collision. | disarmyouwitha |
| 2027-01-01 | Depth is a menu of three: FEZ, OURS and FINAL, and FINAL is the default. FINAL follows FEZ, but she still shows while part of her does, so she can go by behind a top-only block, and Down + jump works as in OURS. A full block always stops her, at any depth. Going behind full blocks too was the other option. | disarmyouwitha, picking the defaults Claude proposed |
| 2027-01-02 | With FINAL, Down + jump takes her to the highest floor below where she fits and part of her shows, straight through a top-only block, or else off the front or the back. On each floor, every place in front is tried before any behind, and she never lands with her head inside what she dropped from if there is a clear place. Before, a lower floor in front beat a higher one behind, and she could not drop from behind a low wall. FEZ and OURS keep the old way. | disarmyouwitha |
| 2027-01-02 | With FINAL, a low block she stands behind is cover. Monsters cannot see or hit her there, though part of her shows. Letting them see her was turned down. | disarmyouwitha |
| 2027-01-02 | With FINAL, she steps clear of a top-only ledge that her head would be inside of, in front if there is floor or else behind. Before, she walked through it, and was drawn in front of it, even over thin air. With no clear place she still walks through. | disarmyouwitha |

## Review log

Codex's comments on draft 1 are in full in commit `bc60fac`. Points not listed here were accepted and are in the text.

| Codex's point | Answer |
| --- | --- |
| Agree on the depth rules' contract before the world model | Yes, and it came out smaller: one function after each step and one option on drops. The world model never sees it. |
| A check after each step can't do everything in the FEZ table | Right for drops, which have their own option. Turns turned out not to need one. |
| Decide whether FEZ depth may jump through solid blocks | It may. Only the arrival needs to be clear. It is off by default, so this is safe to try. |
| Replays need more than the view lock fixed | Right, and it is the same problem as the Three.js rule. It is now step 3. |
| Keep old ink in a temporary store during the world model step | No. That builds something only to delete it. Ink cells stay on the blocks until step 5, and "views can be thrown away" is checked there. |
| Convert the brush's direction as well as its position | Yes: `turn` on each stamp. |
| A long list of fields for the debug report | Partly. It starts with what is needed to replay her movement. |
| Around ten FEZ test cases | Eight, one for each way it can go wrong. |
| Measure slow frames during sustained fire before optimising | Yes, in step 5, before changing the 640 limit. |

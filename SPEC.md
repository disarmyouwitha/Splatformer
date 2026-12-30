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

> **Codex:** **guess:** Agree with diagnostics first and FEZ placement as an isolated, reversible experiment. Make a small common placement/clearance helper in step 2, not a fifth independent search. I would agree the policy contract (physical support, projection, clearance and warp semantics) before step 3; defer replacing the existing four searches until step 6. Step 3 should be neutral to the chosen policy. This avoids migrating one-off FEZ assumptions into the canonical world.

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

> **Codex:** **read:** `advanceRunner` is the ordinary movement entry point, but `Room.rotate`, respawn, launch, and enemy knockback also mutate player state (see `game/session.ts`, `game/launch.ts`, `game/enemies.ts`). Preserve those explicit transitions; define the boundary as ordinary simulation movement rather than literally the only writer.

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

> **Codex:** **read + guess:** I accept these reported timings as the author's measurements, not measurements I independently reproduced. A step using 2–12 µs is indeed about 0.024–0.144% of the 8.33 ms tick budget, not necessarily of total CPU work. The ink-cap result is encouraging but one missing cell is not zero, and disappearance before a turn is an observable inconsistency. Add mixed-owner overpainting, narrow exposed strips, and repeated depth/view changes to the wall tests; measure p95/p99 frame time during sustained firing/blasts before investing in an index.

### Findings

1. **Turning is handled separately by each kind of thing.** `room.rotate`, `turnEnemy`, `SewerDrain.turnTo`, `CourseProps.reattach`, and golden eggs in `rebuild` each do their own turn. One of them going wrong puts that thing in the wrong place. *(read)*

> **Codex:** **read:** Confirmed (`game/turn.ts:52–57`, `game/level.ts:194–233`, `game/enemies.ts:44–49`, `course-props.ts:80–84`). Distinguish coordinate conversion from intentional turn events: enemy attack cancellation, warning reset, drain activation, player velocity/contact reset, and aim/camera centering. Centralize the event rather than erase these effects.
2. **A turn deletes every shot and bomb in the air**, because `rebuild` calls `clearProjectiles()`. With one world they could stay. See [question 2](#open-questions). *(read)*

> **Codex:** **read + guess:** Confirmed `rebuild` clears projectiles and particles, and respawn also explicitly clears projectiles. Keep the cancellation as an explicit turn policy by default. Surviving shots additionally need a world direction/velocity and a defined interaction projection (firing view or new view); a world point alone does not make that safe.
3. **The cells on a block mix two ideas.** `block.ink` means "ink she can use from here, at any depth", and it is also read as "ink that is here". She swims at full speed on a floor inked 16 m behind her *(measured)*, which we want. But a Salmonid reads the same cells to decide whether to leave a trail, so ink in another lane can stop it painting its own *(measured)*.

> **Codex:** **read:** Confirmed `Room.sampleSplat` copies coverage across coincident projected edges, while `leaveTrail` reads `deck.ink.top` (`game/enemies.ts:92–97`). I did not independently reproduce the 16 m measurement. Also `advanceWallCoat` (`physics.ts:206–227`) writes directly to `b.ink` and trail before `game/runner.ts:37–52` calls `room.splat`, which may reject the mark. Route that through the physical ink writer (including success/failure and cost/recoil) before making contact ink read-only.
4. **The surface form of ink already exists.** `src/ink-burial.ts` converts each stroke to a fixed block and face to find covered ones. Step 4 mostly moves that conversion to the moment the stroke is made. *(read)*

> **Codex:** **read:** Yes, `InkBurial.key` and its sample coordinates convert to fixed faces/world positions. However `room-ink.ts:92–137` and `ink-burial.ts:63–135` also use the original oriented fan axes and clipping; `strokeFans` is seeded by ID and is asymmetric. Preserve the signed local brush basis (or canonicalize the generated fan geometry) as well as position/radii, especially on top/bottom faces across 90/180-degree turns. Otherwise old and new coverage might match while visible droplets rotate/flip.
5. **Replays need one fix first.** The simulation runs in fixed 1/120 s steps, and `Math.random` appears only in splinters and drips. But the turn lock (`updateTurnLock`) counts in drawn frames, so whether a turn is allowed can depend on frame rate. *(read)*

> **Codex:** **read:** The frame-dependent lock is real, but not the only issue. `main.ts:78–99,124–145` polls controllers and advances turns/launches in frame time; `game/turn.ts` accepts turns directly; `game/aim.ts:updateAim` unprojects through the drawn camera and `playerMuzzle` uses actor offsets. Enemy gunners even use mesh position for their shot origin. I did not audit every random call. For deterministic replay, record normalized per-tick moves, aim/weapon/turn commands and initial state; make turn acceptance and gameplay muzzle/aim authoritative, or record resolved commands. Separate gameplay timers from presentation. A runner-only replay is useful much sooner.
6. **Standing on a different floor changes more than depth.** Checkpoints need her on the right block (`goalOnSupport`), Salmonids hunt her only on their own block, and the spawn shield checks her lane. This matters for FEZ depth, below. *(read)*

> **Codex:** **read:** Confirmed nuances: `goalOnSupport` tests the support's depth and horizontal extent, not a literal block ID; `salmonPlayerDeck` falls back to highest projected floor below airborne players; `protectedBySpawn` checks depth and shield bounds. `leaveSpawn` and projectile shielding also have their own rules. Define projected checkpoint/pad acceptance explicitly and test overlapping goals, spawn departure and enemy pursuit.

### Where this differs from Codex's review

Agreed: one world, ink on surfaces, physical ink kept apart from projected ink, no rebuild on a turn, a debug view, no physics engine, and changing things a piece at a time.

| Codex's review | Here | Why |
| --- | --- | --- |
| Diagnostics last | First | It helps test every other step, and disarmyouwitha wants to test FEZ depth now |
| Spatial index and cached floor spans | Only if levels pass about 100 blocks | Movement uses under 0.2% of its time |
| Separate gameplay ink from the 640 cap | Check walls first | Tops lost almost nothing in the test above |
| One resolver soon after V1 | Last | FEZ depth may change what it has to do |

> **Codex:** **guess:** I agree with these priority changes given the measurements, except I would establish the small shared clearance/support primitives and policy interface now. No full spatial index until profiles justify it; a block-ID-to-projection lookup is a correctness improvement as much as an optimization. Do the canonical model before broad search replacement, but do not wait until step 6 to share the new FEZ helper.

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

> **Codex:** **read + guess:** Before step 4, `block.ink` cannot answer the physical question. Derive a diagnostic-only physical slice from the original marks (actual platform/face, depth/width, order, initial coat and clipping); label it approximate until the canonical sampler exists. Do not infer it by reading `rimInk` or a second projected block. Record actual selected support and effective wall/grip lane as separate labels.
- **Copy report**: all of this as text, with the level, view and last two seconds of input, to paste to Claude or Codex.

**How**

- The functions in `runner-depth.ts` take an optional `explain` callback and call it where they already reject a lane. The rules are never written a second time for the debug view.
- New code goes in `src/game/depth-debug.ts`.

**Done when** the panel explains a walk-around, a drop and a refused drop in the FEZ level, and all movement tests give the same results with it on and off.

## Step 2: FEZ depth checkbox

**Tune → Movement → FEZ depth**, off by default. It can be switched at any time during play.

> **Codex:** **guess:** Good experiment, but name the contract 'FEZ placement' rather than promise faithful FEZ physics. Decide and document safe switching: apply the new policy on the next ordinary tick, not during a turn/launch; switching off should retain the current valid position, not teleport back. When in a committed drop, grip or surge, either defer or explicitly revalidate/cancel; record the setting and tick in the debug report.

### What differs

| | Now | FEZ depth |
| --- | --- | --- |
| Standing where a floor at the same height is nearer the camera | Keeps her lane | Moves to the nearest floor |
| Something hides her | Goes around only if floor connects | Moves in front of it |
| Landing | Keeps her lane if the floor reaches it | Nearest floor at that height |
| Down + jump | Highest floor she can reach without passing through a wall that shows | Highest floor that shows below her, in its nearest lane |
| After a turn | Keeps her world position | Then moves in front, if hidden |

In the flat view these moves are invisible. That is the point of FEZ's rules.

> **Codex:** **read + guess:** They are geometrically invisible from the exact flat camera, not necessarily gameplay-invisible (support, ink, shield, pursuit, glass, prop collisions and projected occlusion can change). I have not verified the original FEZ implementation against this table; call it a FEZ-inspired policy and judge by playtest.

### The rule

After each movement step, and once when a turn ends:

1. **On the ground:** find floors at her height, under her on screen. Stand on the one nearest the camera. If she is already on it and visible, change nothing.
2. **In the air or on a wall:** change nothing, unless an opaque block hides her. Then move just in front of it.
3. Never move her into a solid block or a crate. If no clear lane exists, keep the old one, and have the debug view say so.

> **Codex:** **read + guess:** Specify whether FEZ may teleport through intervening solid volume or only select a swept-clear path. The proposal 'moves in front' conflicts with the invariant 'never moved through a solid block' unless that is decided. I recommend explicit projection relocation (endpoint-clear, with a separately named teleport rule if Joshua wants it), while ordinary walks/drops require swept clearance. Check the full body width/depth and current form/headroom, not just `hiddenAt`'s point; use real solids, glass, invisible solids, props/doors and top-only support semantics. Candidate floors need actual x footprint and a usable z interval; define deterministic ties, frontmost usable lane vs current 3 m standing inset, and what happens if no floor exists. In air, preserve velocity unless the policy says otherwise; a wall latch must not survive a move to a lane that no longer permits that grip.

This is a new function, `fezDepth`, in `runner-depth.ts`, called from `advanceRunner`. With FEZ depth on, "Minimize depth shifts" has no effect.

> **Codex:** **read:** A post-step function alone cannot implement the table. `drop()` calls `tryDrop` before `step`, sets `dropFrom/frontDrop`, and filters contacts; `walkAroundWall` is called inside side collision, and `followSupport` runs after physics (`runner-step.ts:20–59`). A refused drop has consumed the jump before FEZ placement sees it. Prefer an explicit policy for pre-step/drop, movement contacts, post-step landing/placement and turn settle. Keep `frontDrop`'s selected lane through the fall or define an intentional override; disabling the minimize checkbox must also disable its actual routing policy, not just its UI.

### What it touches

- **Swimming** should mostly feel the same, because projected ink already counts at any depth.

> **Codex:** **guess:** Test this, not just coverage. Support switching can change friendly/hostile ownership at overlapping edges, wall grip, ink regeneration and jump momentum. Commit depth + support/contact identity atomically (ground, supportTop, wall/ledge/roll/drop references as appropriate), recompute current contacts and spawn protection before downstream weapons/ink/monsters/goals. `ready` currently captures pre-step `bs` and `p.spawnInk`; a new post-step warp can otherwise leave old-lane data for that tick.
- **Her own ink** goes where she is. Moving forward paints the nearer block, and the difference shows after a turn. This is the main thing to judge while playing.

> **Codex:** **read:** More precisely, `Room.inkHit` selects the visible hit and `impactDepth` chooses its lane, not necessarily the player's supporting block. `stayInLane` is captured when firing. Test a shot before/after a FEZ placement and a wall coat/projected rim; do not rewrite existing projectile rules to force paint onto the foreground floor.
- **Checkpoints, launch pads, monsters and the spawn shield** (finding 6). A nearer floor can take her off the block a checkpoint needs. With FEZ depth on, checkpoints and pads count when the view shows her standing on them. Monsters keep the current rule for now.
- **The 3/4 and over-the-shoulder cameras** will show her jump in depth. Ease the drawn position over about 0.1 s and leave the real one immediate.

> **Codex:** **read + guess:** `camera.ts:88–101,115–125` already distinguishes real depth, flat-side presentation and turn correction. Keep interpolation cosmetic and independent from simulation; don't let easing alter aim, muzzle or turn acceptance. During a turn, run FEZ placement once at a defined simulation/event boundary before gameplay resumes; avoid a duplicate correction after `turnLanding` and keep the render blend continuous.
- **Bombs and shots** keep the current rules.

### What it leaves out

FEZ also lets only the front-most thing in the view collide. That needs levels where many walls are top-only or not solid at all. Ten of our 13 levels have only full blocks, and the other three have five top-only blocks among them. With that rule, each full wall she now walks in front of would stop her. So this step changes **where she is placed**, not **what blocks her**. If it feels good, the second half needs level changes and a no-collide block type in the editor.

**Done when** the checkbox works in the FEZ, FEZ2 and Four Corners levels, movement with it off is unchanged, and tests cover: nearer floor, hidden after a turn, no clear lane, and a checkpoint on the farther floor.

> **Codex:** **guess:** Add small focused fixtures: equal-height foreground/rear floors with distinct support IDs and ink, grounded relocation immediately before firing, hidden airborne squid under a ceiling, wall-grip/surge invalidation, blocked foreground by glass/door/crate, down-jump that old policy rejects but new accepts, switch off/on mid-drop, and turn settlement. Compare off-mode per-tick state/contacts with the baseline. This is a small set of high-value tests, not a long automated playthrough.

**Then stop.** disarmyouwitha plays both and picks one: keep ours, switch to FEZ, or keep the checkbox.

## Step 3: One world

**Coordinates.** World space is today's first view: `x` east, `y` up, `z` south toward the first camera, with zero at the centre of block 0. Quarter turns are then only swaps and sign changes, so they add no rounding. Level files keep their own coordinates, and one function converts them on load.

> **Codex:** **read:** This matches current `RoomShape` horizontal origin (`x-deck.x`, `z-deck.z`), but `y` is not re-centered today; say 'horizontal centre of block 0, existing authored y datum'. `roomPlatform` resolves legacy lane/default depth and `resolveSpawn` handles buried/invisible pads before conversion. Keep those semantics and export named point/vector transforms (`worldToView`, `viewToWorld`) and a direction/face mapping; a vector never receives the translation. Test rectangular/non-centered rooms, 1 m grid and explicit depth, all four views.

**Names.** A block's ID is its index in the level file, which is stable while a level is being played. Its six faces are `top`, `bottom`, `north`, `south`, `east` and `west`, as `uninkableFaces` already uses. If ink is ever saved with a level, blocks will need stored IDs. Until then, don't add them to the files.

> **Codex:** **guess:** Agree. Give runtime props/entities their own IDs or tagged references, so `ground`/wall references distinguish a solid from a crate. Use `(solidId, side)` as the stable surface ID, and specify signed local axes for all six sides in a single table. Retain coat, sealed-face metadata, invisible/ghost/glass flags and initial ink explicitly; the example type is illustrative, not sufficient as the whole canonical model.

```ts
type Side='top'|'bottom'|'north'|'south'|'east'|'west';
type WorldPoint={x:number;y:number;z:number};
type Solid={id:number;center:WorldPoint;size:WorldPoint;coat:Coat;topOnly:boolean};
```

**Views.** A view holds only things worked out from the world: each solid's rectangle, its depth, and what hides what. It can be thrown away and rebuilt at any time.

> **Codex:** **read + guess:** This is the big architectural acceptance criterion. Currently `Block` holds mutable ink/trail and `State` holds block identity (`ground`, `wall.b`, `dropFrom`, roll/ledge and coat refs), so views cannot actually be discarded. Introduce stable IDs in canonical state and an adapter that resolves them to transient per-view `Block` objects for the unchanged solver. Until step 4, explicitly keep legacy ink in a compatibility store keyed by solid/view, not hidden in disposable geometry. Build four immutable geometry projections (or lazy caches), with ID→projected block maps, and prove destroying/rebuilding a cache does not change world state.

**Who moves.** Her, monsters, drains, crates, shots, bombs, pads, eggs and bomb targets all store world positions. A step reads her position through the view, runs the same flat physics, and writes the result back. `physics.ts` does not learn about 3D.

> **Codex:** **read + guess:** Yes, but positions alone are insufficient. Distinguish world pose/velocity/home/patrol from view-relative facing, aim, direction, input, warnings and gameplay phase. Preserve `CourseProps`' odd/even collision rules and gate width changes until separately decided (see `course-props.ts:95–124`). Enemy patrol direction, attack reset, spawn/goal selection, bomb support and launch start/target also need explicit adapters. Prefer pure read/project/write boundaries so no second mutable authoritative x/z exists; `physics.ts` can keep its projected scratch State.

Convert one kind at a time, each in its own commit: eggs and pads, drains, crates, monsters, shots and bombs, then her. Each commit deletes that kind's turning code.

> **Codex:** **guess:** I'd add a first commit for immutable geometry/IDs/transforms and round-trip tests, then convert static anchors, props, drains, enemies and the player (or player before projectiles if the adapter is ready). Shots/bombs currently die on turn, so converting them is simplest after canonical player/aim origins; world position plus explicit firing-plane semantics if survival is ever enabled. Keep small compatibility adapters for old consumers; delete duplicate coordinate storage only when all writers for that kind have moved. Step 3 and 4 can have a narrow temporary ink adapter, not a second permanent model.

**Done when** `turnEnemy`, `turnTo` and the turning half of `reattach` are gone, and turning changes one number: which view is showing.

> **Codex:** **read + guess:** Refine this: switching orientation changes one projection index, plus explicit gameplay events (possible player relocation, attack/drain resets, projectile clearing, etc.). Those must remain when FEZ off. Test a cache rebuild and a four-turn cycle for world positions/IDs/physical ink, plus transitions while grounded, airborne, in a grip, with damaged crates/open gates/drains/eggs and shots in flight. Step 5 removes actual render rebuild; step 3 must not claim it already did.

## Step 4: Ink on surfaces

```ts
type InkStamp={id:number;solid:number;side:Side;u:number;v:number;ru:number;rv:number;owner:number;trail:boolean};
```

`u` and `v` are measured from the middle of the face, and `id` gives the order. No view is stored.

> **Codex:** **read + guess:** Require explicit signed face axes and a brush orientation (quarter-turn or oriented local basis), unless the shape is transformed at creation. In the current renderer `strokeFans` uses asymmetric offsets, so swapping radii alone is not equivalent. Preserve IDs/seeds, winding, clipping, visible-rim ownership and initial coat/sealed-face semantics; initial paint from `RoomShape.inkOpenSides` is physical authored state, not a transient stamp.

There are two kinds of ink, with different names in the code:

| | Physical ink | Contact ink |
| --- | --- | --- |
| What it is | The stamps. The only record of ink. | What this view lets her use |
| Who changes it | Shots, blasts, trails, her wall coat | Nobody. It is worked out from the stamps. |
| Who reads it | Drawing, monster trails, scoring if we add it | Swimming, climbing, gripping, enemy-ink damage |

**Sharing edges stays.** Faces that line up in the view share contact ink, so she can climb ink at another depth. This becomes one named function with its own tests. It is a rule of the game, not a side effect.

> **Codex:** **read + guess:** Fully agree. The canonical physical sampler must restrict coverage to the stamped physical face and lane; projected sharing is a separate pure policy. Drawing currently also reads derived rim/facing newest-owner maps for clipping, so 'drawing reads physical ink' means physical stamps plus derived presentation masks, never mutating physics contact cells. Provide APIs like `samplePhysical(surfaceId,u,v)` and `sampleContact(view,edge,at)`; wall coat uses the real stamp writer. Verify different owners on aligned-but-disjoint surfaces, and physical trail on one lane not suppressed by another.

Two effects to expect:

- Salmonid trails read physical ink in their own lane. This fixes finding 3 and may add ink, so it gets its own commit.
- `ink-burial.ts` gets simpler, because stamps arrive in the form it already converts them to.

**Before changing the cap,** repeat the 640 test on walls, and count visible ink as well as swimmable cells. Change it only if something is lost.

> **Codex:** **read + guess:** `Room.splat` deliberately removes actual stamps above 640; physical state is lost if a still-visible stamp is evicted, even when projected cells happen to agree. Burial may prove a stamp fully hidden, but cap eviction is a different operation. Keep the limit until mixed-owner wall/top coverage and visual tests expose need; if needed compact into persistent surface coverage or merge prior strokes, not an unbounded history. Explicitly distinguish visual detail limits from gameplay coverage lifetime.

**Done when** no ink code outside the view asks which view a stroke came from, and old and new ink cells match for the same random strokes on every level.

## Step 5: Turn without a rebuild

- Block meshes, signs, pads and paint are built once per level, in world space. The camera goes around them.
- Only view-dependent parts update: visible rims, facing walls, contact ink and labels that face the camera.
- `rebuild()` is left for loading a level, and its `turning` option goes away.
- A respawn stops calling `rebuild(true)` too.

> **Codex:** **read:** `rebuild(true)` also clears runoff/particles, rebuilds the spawn shield and pads, preserves bomb objectives/props/enemies, and respawn resets enemy attention, timers, drains, projectiles and input. Extract the reset/cleanup semantics into explicit lifecycle operations; test that destroyed crates/secured targets/ink persist and temporary effects reset. The same caution applies to turns.

**Risk:** this touches how the level is drawn, more than any other step. Compare screenshots of all four views on three levels before and after.

**Done when** the work done at a turn stays under 4 ms on the four levels measured above, and turning looks the same.

> **Codex:** **guess:** Good target; specify same PC/browser/levels, warm and cold runs, p95 plus worst case, measure turn CPU work separately from rendered frame/GPU work. `RoomInkRender.update` currently clears its batched geometry on a view change; world-resident physical ink can still need projection masks/rims refreshed, so include that cost and screenshot comparison.

## Step 6: One depth resolver

Today four functions each search for lanes, with much of the same checking: `walkAroundWall`, `tryDrop`, `followSupport` and `turnLanding`. FEZ depth would be a fifth.

Replace the shared part with one search: *given a place on screen and a height, list the lanes that have floor and room for her, with a reason for each one that fails.* Each move keeps its own small rule for choosing from that list.

> **Codex:** **read + guess:** A floor-at-point query alone cannot replace swept corner routing, drop departure clearance, airborne/wall placement or turning's search over x AND z. Share geometric primitives: valid support intervals, body clearance, swept reachability, occlusion, stable ranking and rejection reasons; compose them for the different operation-specific constraints. Return a candidate/result (including support ID and reason), then commit state in one place. Keep the current behavior oracle and deterministic tie-breaks instead of forcing all paths into one generic query.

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

> **Codex:** **guess:** Explicitly qualify this invariant for FEZ relocation if endpoint-only warps are approved; otherwise assert swept-body clearance for every lane change. The four-turn invariant should also account for legacy turn relocation/reset rules and floating-point tolerance after motion. Test state hashes of canonical geometry/stamps separately from intentional gameplay changes.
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

> **Codex:** **guess (informed by the reported measurements):** No specific measured slow case. My original concern was scaling repeated `touchable`, `surfaceOf`, `hiddenAt` and paint/neighbor scans with dense levels and simultaneous projectiles. 20 blocks and 2–12 µs per movement step do not warrant a spatial tree. Prioritize stable ID maps and static adjacency only as needed for architecture; profile sustained paint/blasts/turns and a synthetic 100–200-block level before choosing a grid/BVH. The 100-block threshold is a benchmark trigger, not a requirement to add an index.
2. Is "world space is the first view" enough, or is there a reason to use the level file's own coordinates?

> **Codex:** **read + guess:** Yes, first-view coordinates are sufficient and my preference for this engine: the existing origin and quarter-turn convention already work. Clarify horizontal origin only, preserve authored y, normalize legacy level fields once and implement inverse transforms for editor/debug tooling. Authored coordinates matter only for import/export and cross-level placement if ever needed; don't force a file conversion. One canonical point and direction transform, including signed surface axes, is the important part.
3. What would you add to **Copy report** to debug a depth bug without running the game?

> **Codex:** **guess:** Include commit/build SHA, level ID + exact serialized geometry or shareable JSON/hash (custom edits matter), active view and previous view, settings (FEZ/minimize/form/turn pivot), tick number, pre/post world and projected x/y/z/vx/vy, support/wall IDs and face, current form/body bounds, drop/charge/roll/surge flags, last depth decision with candidate intervals/scores/reasons and actual blockers (IDs/AABBs/material incl. props), physical/contact ink samples and most relevant stamps, old/new contact sets, nearby props/goal/shield/enemies, and normalized tick-by-tick inputs including aim/jump press/release/turn/toggle. Capture a small ring buffer BEFORE the bug (not just final state); version the report as JSON plus readable summary, omit unrelated personal/browser data. Make capture bounded and debug-only. For movement-only reproduction, a minimal fixture of geometry + starting state + moves is even better.

## Decisions

| Date | Decision | By |
| --- | --- | --- |
| 2026-12-30 | One authoritative 3D world, and ink as a property of surfaces with physical and projected ink kept apart | disarmyouwitha, from Codex's review |
| 2026-12-30 | FEZ depth is a Tune checkbox, so both can be played | disarmyouwitha |

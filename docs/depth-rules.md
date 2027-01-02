# Depth rules

A room is 3D, but the game is played from the side. So "is that in the way?" has two answers: what the view shows, and what really stands at the same depth. These rules say which one counts.

| What | Which answer counts |
| --- | --- |
| Standing and walking | Real depth. She stays in her lane while her floor holds her. |
| Walls, landings and climbs | Mostly the view, with the limits below. |
| Shots and blasts | The view. If it looks like a hit, it is one. |
| Bombs in flight | The same as for her. They pass in front of walls, not behind them, and land on floors the view shows. |
| Monsters | Real depth. Walls stop them or send them round just as they do her. They hit her at any depth of their floor. Walls between them and her stop them. See [Monsters and walls](#monsters-and-walls). |

"Lane" means her depth: `z` on her `State`. "Front" and "near" mean closer to the camera. A **full** block is solid from every side. A **top-only** block can be landed on, and jumped up through from below. See [when a block is in her way](#when-a-block-is-in-her-way) for its sides. Both hide what is behind them. Glass counts only in her own lane. A **background** block counts for nothing, from any side.

The code is in `src/runner-depth.ts`, unless a section says otherwise.

## The three sets of rules

**Tune → Movement → Depth** picks one, and − on a controller steps through them. The game starts on **FINAL**.

| | FEZ | OURS | FINAL |
| --- | --- | --- | --- |
| Does a **full** block that lines up with her stop her at any depth? | Yes | No, not if it is behind her | Yes |
| Does she still show while a closer block covers only part of her? | No | Yes | Yes |

So with FINAL, each kind of block means one thing. A **full** one always stops her. She goes by a **top-only** one in front, or behind it while part of her shows, and otherwise its side stops her. A **background** one never touches her.

In the rest of this guide, "FEZ depth off" means OURS and "FEZ depth on" means FEZ. **FINAL follows what it says for FEZ depth on, except here, where it follows FEZ depth off:**

- **What counts as hidden** (`hiderOf`): only what covers all of her, standing up, or a block she is inside that reaches below her head.
- **Passing behind** (`goesBehind`, `walkBehind`): as with it off, but only behind a top-only block.
- **Landing:** she can land behind a block while part of her shows, if there is no place in front.
- **Ledges at head height** (`stepClear` in `src/fez-depth.ts`): she never stands with her head inside a top-only ledge if there is a clear place on her floor. Walking into one, landing under it or standing up there takes her in front of it if there is floor, or else behind if part of her still shows there. With no clear place she walks through it, as with FEZ depth off. Monsters do the same.
- **Down + jump** (`landingBelow`): it takes her to the highest floor below where she fits and part of her shows, in front or behind. She falls straight through a top-only block, unless she would land with her head inside it. Otherwise she goes off the front, as far out as it takes to get past what is below, and off the back only if nothing in front works. So she can drop from behind a low wall or a ledge, but never through a wall that is between her and where she would fall. She still needs headroom as the view shows it. None of the steps under [Dropping](#dropping-down--jump) about edges and lower floors in front apply.
- **After a turn:** she is only a silhouette if it covers all of her.
- **In the air:** she is still moved out in front, but only when she is covered completely.

The **FINAL LAB** level has a station for each of these. In the code, the rules are `DepthRules`: `false` is OURS, `true` is FEZ and `'final'` is FINAL.

## Where she may stand

Two rules hold for every move, with FEZ depth on or off:

- **Never behind or inside a block**, unless a turn of the room put her there.
- **Never on air.** There is real floor under her feet, at her own depth.

### What counts as hidden

`hiderOf` in `src/runner-depth.ts` answers this for every move. It is the main difference between the two modes:

| | FEZ depth off | FEZ depth on |
| --- | --- | --- |
| A nearer block covers part of her | She shows | Hidden |
| Nearer blocks cover all of her, standing up | Hidden | Hidden |
| She is inside a block | Hidden, unless it only reaches her head | Hidden |

With it off, she is measured standing up, so squid form makes no difference to where she can go. Stacked blocks count together.

### When a block is in her way

| | FEZ depth off | FEZ depth on |
| --- | --- | --- |
| **1. Real floor in front** | She passes in front (`walkAroundWall`) | A top-only block: the same. A full one still stops her. |
| **2. Floor behind, and part of her would show** | She passes behind (`walkBehind`) | Not allowed. The view is flat, so there is no room behind. |
| **3. Neither** | Its side stops her | The same |

A block behind her never stops her with FEZ depth off. With it on, a full one does, and a top-only one does not.

**A top-only block** differs from a full one in two ways: she can jump up through it from below, and it never stops her from behind, even with FEZ depth on.

In FEZ, most platforms are top-only, and their sides probably do not stop Gomez. Ours do when there is no floor in front, because going on would put her inside the block or on air. Letting the floor she can see hold her was tried and rejected: it put her 4 m out on air.

### Landing

She only lands where she can really stand (`landsOnFloor`). If her own depth is behind or inside a block, she moves to the closest place in front on that floor, or, with FEZ depth off, behind (`standingSpot`). If the floor has no such place, she falls past it, even out of the level.

In the air, the side of a top-only block stops her only where she would come down behind it or inside it.

### After a turn

A turn can leave her hidden, and she shows as a silhouette. FEZ calls this Background Mode (`inBackground`). Until she shows again, with FEZ depth on or off:

- **Only what is at her own depth counts.** The first block in her lane stops her, full or top-only, even one the view hides. Blocks nearer the camera or behind her do not.
- **Nothing changes her depth.** She is not moved in front or behind.
- **She can't drop down.** FEZ limits what Gomez can do here too.

She walks out at either end, or the room turns. Once she shows she can't walk back in. She can walk off an edge she can't see, and can come out past a wall that would stop her in front. Both were agreed.

`tests/fez-depth.test.ts` plays random moves in both modes, and checks that she is never hidden without a turn and never on air. `tests/gauntlet.test.ts` does the same in random worlds, with climbs, rolls and turns mixed in.

## The three main rules

Adapted from FEZ. See [where these rules come from](#where-these-rules-come-from).

1. **Stay visible.** If the next step would take her behind a block, prefer a clear route in front. Check the outline of both full and top-only blocks.
2. **Stay supported.** A sideways detour needs connected ground and room to reach the new lane. A landing needs real floor too. When it is a different floor, prefer the nearest usable one to the camera, and move onto it no further than she has to.
3. **Otherwise keep the lane.** If she is visible and her floor holds her, leave her where she is. A closer floor alone is no reason to move her.

## What can change her lane

| Move | Function | What it does |
| --- | --- | --- |
| Walking up to a wall | `walkAroundWall`, `walkBehind` | Steps around the camera side, or behind it with FEZ depth off |
| Down + jump | `tryDrop` | Picks a floor below |
| Landing or stepping onto a floor | `staySupported` | Moves her onto that floor, if it misses her lane or a block hides her there |
| A ledge at her head | `stepClear` | FINAL only: steps in front of a top-only one she would be inside, or else behind it if part of her still shows there |
| Something that covers her | `stayVisible` | FEZ and FINAL: moves her out in front |
| Turning the room | `turnLanding` | Keeps her spot if it fits, else finds a clear one on the same floor |

Near an edge she can be off balance (`offBalance` in `src/physics.ts`): three lines go down from her, one from each side and one from the middle, and two of them miss the floor. For now it only makes her teeter.

Respawning puts her at the last checkpoint she reached, or at the spawn if she has reached none, and turns the room back to South. In a locked room the view stays as it is: she is placed as from the South, and then the room turns to the locked side. So she keeps her spot, but a wall can hide her there. That goes for dying and for reloading a checkpoint. Nothing else moves her in depth.

## Walls and floors

- Walls that line up in the view count by their visible edge, not by how close they are to her lane.
- A wall that crosses her lane stops her at its edge. A lane in front of a wall stays open, even where it steps down to a lower floor.
- Walking off an open edge is a fall.
- Jumps, rolls and climbs use their own contacts. After a landing on another floor, she stands at its closest edge, with both feet on.
- **She is a squid only while she holds the button.** When she lets go, she stands up. The same goes wherever she has no room to stand, such as after a turn or a landing, for a full ceiling that is really over her at her own depth (`lowCeilings`). With FEZ depth on, a full ceiling that shows over her counts at any depth, and so does one that would hide her with no floor to step onto in front:
  1. She drops to the next floor below, by the rules for [Down + jump](#dropping-down--jump).
  2. If she can't, she slides out to the closest side as a squid, if that keeps her on the platform (`ceilingPush`). Nothing pushes her off an edge.
  3. If neither works, she stays a squid until there is room. While [a turn hides her](#after-a-turn), only ceilings at her own depth count.
- A full ledge at head height follows the same rule as a wall when she walks up to it:
  - **Behind her:** it is not in the way. She walks past in front of it, and can stand up there.
  - **In her lane:** it stops her at its edge. A squid still fits if the gap is at least 0.4 m.
  - **Nearer the camera:** she walks in behind it and can stand there while part of her shows (`goesBehind`). She can't jump up behind it.
  - With FEZ depth on, all of these stop her.
  - If a turn leaves her standing behind one, she can walk back out.
- She can walk and stand up through a top-only ledge that covers only her head. With FEZ depth on, that works only if it is behind her. With FINAL she [steps clear of it](#the-three-sets-of-rules) first, if there is room.
- A block that crosses her lane is never drawn over her. If her arms reach past its edge, or she jumps up through a top-only block, she is drawn in front of it. If she is about to come down behind that block instead, she is a silhouette on the way too. Only blocks wholly nearer the camera turn her into a silhouette.
- While a low full ceiling pushes her out, the squid is drawn in front, unless something already covers it. Then it stays a silhouette. Her lane stays the same.

### Walking around a wall

When she walks or swims along the ground toward an opaque block that would hide her, she steps out in front of it, **only just far enough to clear it**, as in FEZ. If something else is in the way there, she takes the next clear lane. This holds for full and top-only blocks, and from either direction.

- Check before her body reaches the corner.
- Any floor under her feet counts, so one that only starts at the block's corner is enough.
- The route needs connected floor at her height, room to move sideways in depth, and clearance past the edge.
- If she already clears the block in front, keep her lane.
- If something already hides her, she stays at her depth until she has walked out. See [after a turn](#after-a-turn).
- With no route in front, see [when a block is in her way](#when-a-block-is-in-her-way). Passing behind needs the same connected floor and clear path. She steps back only just far enough, or forward into a gap between the wall in her lane and one nearer the camera, whichever is closer. She then stays in that lane.
- With FEZ depth on, she can also hop to a floor in front that does not join hers.
- The check looks ahead to the corner only. It does not plan a route across the level.

To check it, approach the purple block in FEZ from the right with the blue floor open in front, and walk left. She should stay visible all the way across, with the block set to full or top-only. Then block the way to the front lane. She should stop at its edge.

### Dropping (Down + jump)

These are the steps for FEZ and OURS (`landingOffEdge`). [FINAL](#the-three-sets-of-rules) has its own. The lane is chosen before the fall starts, and kept through the landing.

1. **Find floors below.** Look for solid floors, not glass, that overlap her width in the view. Try the highest first. At equal heights, try the one with the nearest front edge first.
2. **She has to show.** If something hides her, she can't drop. See [what counts as hidden](#what-counts-as-hidden). She walks out first, or the room turns. FEZ also limits what Gomez can do while he is hidden.
3. **Try the front edge first.** The landing must clear the platform she leaves, and be in front of every other visible full wall that overlaps the fall. Allow 0.39 m on each side of her center.
4. **Keep the far edge as a fallback.** It must clear those same walls, and nothing may hide her where she lands. So she can drop off the back of a floating ledge, but not behind a tower. With FEZ depth off, the ledge may still cover part of her. She never drops through a wall she stands behind, even with her head showing over it. A lower landing in front beats a higher one at the far edge.
5. **Check the space.** Standing needs 1.15 m, and a squid fits through 0.4 m. With FEZ depth on, a floor that shows under her ledge but is too low to stand on ends the search: she stays put, unless she is a squid. If nothing works, she stays put and the press is used up.

When you build a bridge between towers, test the drop from both roofs in the same view. From the nearer tower, the bridge can be a landing in front of the farther tower. From the farther tower, the nearer one can block the same drop.

### Turning the room

- She keeps her place in the world when it still fits, even if a wall now hides her. Then the view shows her silhouette.
- If she would be inside a block or lose her floor, she moves to the closest clear spot on that floor.
- If the new view leaves her no room to stand under a ceiling, [it moves her out](#walls-and-floors): down, or to the side, or she becomes a squid.
- **Turn pivot** changes the camera only. Movement, ink and monsters are the same with either setting.
  - **Runner** keeps her in the middle. The room swings around her.
  - **Level center** frames the whole room at 100% zoom. The room spins in place and she moves across the screen. Zooming in moves the frame toward her, and from 200% she is always in the middle.
  - Each level can keep its own pivot and zoom. See [the level editor guide](level-editor.md#camera).
  - Compare them in **PIVOT TOWER**, which is compact, and **FEZ LAB**, which is long.

### Monsters and walls

A monster cannot see, hit or shoot her through a wall, crate or closed door, and those shield her from its blasts. **FEZ depth** decides what counts as in between (`clearSight` in `src/sim/contacts.ts`):

- **Off:** what really stands between them in the world. A wall that only crosses the line on screen does not count. Shots fly at the monster's own depth.
- **On:** what the view shows. A monster hidden on screen cannot reach her, and neither can one with a wall across the screen between them. FEZ has no enemies, so this rule is our own. FINAL uses this too, so a low block is cover: while she peeks out from behind it, she still shows, but monsters cannot see or hit her. That is on purpose.

**They hit her at any depth of their floor,** with FEZ depth on or off, as long as nothing above stands in between. From the side, a long floor runs into depth, so a hit can come from far away there.

Glass and background blocks do not hide her.

**A monster keeps facing the same way in the world when the room turns**, every kind alike. So after a quarter turn it faces toward or away from the camera, and after a half turn it faces the other way on screen. It only turns by itself: to her once it notices her, or to the way it goes on screen once it walks. A stunned Scrapper does neither, so turning the room never bares its back. Its front and sides are armored, and from a view where it faces toward or away from the camera, shots from either side bounce off. FEZ has no enemies, so this rule is our own.

**Walls mean the same to a monster as to her** (`walkTo` in `src/runner-step.ts`), on a patrol or after her, whichever mode is on. With FEZ depth off it goes in front of a wall, full or top-only, if its floor reaches there, or else behind where someone her size would still show, and keeps that lane. With it on, full walls stop it at any depth. It never leaves its own floor. A wall as deep as the floor stops everybody, and blocks the view.

A monster behind something shows as a dark shape in the side view, as she does.

**A monster is in her way.** It stops her walking and swimming at any depth of its platform, with FEZ depth on or off (`monsterAhead` in `src/sim/enemies.ts`). A jump or a squid roll gets past. It does not stop her through a wall, or from another platform. If a turn or its own steps leave her inside it, she can walk out either way, but no deeper in. A Maws only counts while it is up out of the ink.

**A monster has two patrols** (`patrolInView` in `src/room-spots.ts`): one across the room and one from back to front. It walks the one that runs across the screen, and stands still if that one is empty.

**A sewer drain** opens when she comes within 4 m of where it drops, on its platform, with no wall in between (`nearDrain` in `src/sim/enemies.ts`). It works once. The level stays locked until its monsters are beaten, even if she respawns.

**The room can turn at any time,** with monsters alive or not. **Lock this room** in Tune keeps the whole level as it is: it never turns, with or without monsters. A respawn keeps the view too.

## FEZ depth (experiment)

This is what sets FEZ apart from OURS. [FINAL](#the-three-sets-of-rules) is a mix of the two. It is one menu on purpose: new depth options should join one of the sets, not get a checkbox of their own.

The **FEZ LAB** level has a station for each difference, with what to expect on screen.

- **Off (OURS):** depth is real. Whatever is behind her is never in her way, whether she walks, stands up, jumps or climbs. A block nearer the camera is not in her way either, as long as part of her shows. The one limit is a wall in another lane: nothing may stand between her and it, or she cannot hold it.
- **On (FEZ):** the view is flat, as in FEZ. She stays in front of whatever would hide her, and whatever lines up with her blocks her, at any depth.

The two sides part in two questions in `src/runner-depth.ts`: what hides her (`hiderOf`), and whether she goes by in front of a block (`goesInFront`). With it on, the second answer is always no:

- Full walls and ledges stop her at their edge, walking, jumping or climbing, and she bumps her head on them.
- A squid cannot jump up past a full ledge, and Down + jump will not leave her standing under one.
- The same goes for her bombs.
- A turn, or coming to the front, can still leave her standing in front of a wall or ledge. She can walk back out.

So a tower stops her wherever it stands. Make it **top-only** in the editor if she should walk past in front of it and land on it, or **background** if it is only scenery.

**Only the front-most solid block counts** (`covered` in `src/runner-depth.ts`). FEZ looks from the front and stops at the first block that collides:

- A top-only block in front of a full wall lets her through both. The same goes for ledges over her head, climbs, drops and bombs.
- It has to cover the whole part her body would meet. If any of it shows, the wall counts.
- Background blocks and glass do not collide, so they cover nothing.
- A wall that is really in her own lane always stops her, even when something covers it. This only comes up [after a turn](#after-a-turn), and it is ours: it keeps her out of solid blocks.

Crates and doors block her and her bombs from any lane where they show. She can also open the door and pick up the key from any of those lanes. With it off, all of that needs her own lane, whichever side the room is seen from.

A crate can be **top-only**, set in the editor. A locked door is always solid. To her and to monsters, such a crate is a top-only block, with the same rules in both modes (`withLedges` in `src/runner-step.ts`), until it breaks. Shots, bombs and blasts hit it from every side, as they do any crate.

Her own lane follows FEZ's three rules, and each has a function named after it:

1. **She stays visible** (`stayVisible` in `src/fez-depth.ts`). If a block hides her, she moves in front of it. That includes a block that covers only part of her, and a top-only block she is standing inside.
   - A turn is the exception, as in FEZ. If one hides her, she stays there as a silhouette until she walks out.
   - On the ground it needs floor in front. On a wall, she must still be able to hold it.
   - She jumps to the new lane, even through something solid. Only the place she arrives has to be clear.
2. **She stays supported** (`staySupported` in `src/runner-depth.ts`). This one is the same with it off.
3. **Otherwise her lane stays.** A nearer floor alone does not move her.

Checkpoints and launch pads count from any floor at their height, as long as they show.

Everything else in this guide still applies.

**Depth debug**, just below it, draws the room from above with her lane, and says why other lanes were turned down. **Copy report** copies her last two seconds of movement for Claude or Codex to play back.

## Climbing

A climb checks for obstacles in the wall's lane (`wallSwimContacts`). It does not change hers.

- She needs friendly ink she can reach.
- Holding on to a wall in another lane also needs clear space between her and the wall, for the whole climb.
- Full ledges that cross the climb in the view stop climbs and jumps, unless they are behind her. She goes up in front of those, and can still land on them. With FEZ depth on, they stop her at any depth.
- A climb follows the same [landing rule](#landing): she only lands where there is real floor for her. Catching a top-only edge never takes her to a side where she would be hidden.
- As a silhouette, only what is at her own depth stops a climb.

## Ink

`src/room.ts` holds the ink, and `src/sim/weapons.ts` flies the shots.

- Starting ink and painted ink belong to physical faces. Only geometry touching a face can bury it. Turning changes the view of the ink.
- The game merges adjacent patches of the same ink and removes fully buried stroke shapes. Repainting an identical footprint keeps only its newest impression. There is no stroke-count eviction. A new color replaces the previous owner only where the brush covers it.
- At the exit, **Projected** is how much of the level's floors and walls is hers to swim in, averaged over the four views. Ink counts at any depth, as it does when she swims, so one stripe along a floor or up a wall covers it for that view and the one opposite. Undersides don't count, and neither does a part buried inside another block. **All surfaces** shows the area in square meters and percentage across exposed paintable faces, including walls and undersides. Ink the level starts with in her color counts too, unless something paints over it. Coverage uses the rectangular brush footprint, excluding decorative edge detail.
- What she can swim in is worked out for each view. Edges that line up share her ink, whatever its depth, and that includes ink the level starts with.
- **Enemy ink lines up too, but only as far as it could be walked to in a straight line.** It counts at any depth of its platform. It stops at a wall, full or top-only, and does not cross a gap to another platform. Blocks that touch are one platform. On the front edge, ink behind a wall is only a flat line. It is the same with FEZ depth on or off.
- **Ink that is only behind a wall** shows as a flat line on the front edge, without drips, whoever it belongs to and wherever she is. Enemy ink still only affects her on its own side of the wall.
- In `Room`, a cell with a wall across it keeps its ink for each side of the wall, and she feels the side she is on.
- The side view draws ink the way it plays: newer ink of another color hides whatever it lines up with, at any depth. The top, three-quarter and over-the-shoulder views draw what is really painted, with the newest stroke on top.
- Monsters that leave a trail look at the ink in their own lane. A Scrapper paints up to the front of its body, and as deep as it is wide.
- A shot travels at the depth it was fired from.
- Ink fired in front can hit the visible edges of blocks at other depths, and paint on several lanes can show at once. Edges that line up can share paint.
- Ink fired from behind a wall stays in its lane.
- Falling ink can coat open roofs. Shots fired up can hit the undersides and sides of full ledges. Her own shots go up through the underside of a top-only ledge, as she does. Its sides and top still take ink.
- Ink skips seams buried between touching blocks. A face that sticks out toward the camera is still open.

## Shots, bombs and blasts

`src/sim/contacts.ts` lists what each one can hit, and `src/bomb-depth.ts` moves the bombs.

- Shots and blasts reach crates, the locked door and bomb targets at any depth where the view shows them.
- A bomb starts in her lane. It flies and rolls in front of walls that stand behind its lane. It bounces off walls in its lane, and off walls nearer the camera, where she would stop too.
- It lands on a floor the view shows under it, and takes that floor's lane. From then on, the new lane decides which walls stop it.
- It goes up in front of ledges behind it, as she does, and bounces off the underside of the rest. With FEZ depth on, walls and ledges stop it at any depth. It goes through top-only blocks from the side and from below.
- When it goes off, the blast is ink. It can paint the edges of walls the bomb flew past.
- Where she goes after the throw makes no difference.
- The spawn shield only works in its own lane. Monsters and shots at another depth pass it by.
- A bomb behind a block shows as a silhouette, as she does.
- Bombs and ink in the air survive a turn, and go on exactly as they were thrown. A throw to the right keeps going that way in the world, so after a quarter turn it heads toward or away from the camera. Until it lands or goes off, blocks stop it by the view it was thrown in (`Room.asSeenFrom`). Monsters, her and the blast itself go by the view that shows.
- A block at another depth does not shield a blast that goes off in front of it or behind it.

## Where these rules come from

Many of them come from the developer blog of FEZ and a talk about it, by Renaud Bédard. The rest are layered on top, or are experiments to get the same feel. Read the first post before changing a depth rule, and note here when we part from it on purpose.

| Post | Useful for |
| --- | --- |
| [Collision and Physics](https://theinstructionlimit.com/behind-fez-collision-and-physics) | The three main rules, and which block counts as a hit |
| [Trixels](https://theinstructionlimit.com/behind-fez-trixels-and-why-we-dont-just-say-voxels) | How a 3D world is drawn as flat pixel art |
| [Trixels, part two](https://theinstructionlimit.com/behind-fez-trixels-part-two) | Building block meshes, and drawing only what shows |
| [Cubes All the Way Down](https://gdcvault.com/play/1015865/Cubes-All-the-Way-Down), a talk (GDC 2012, first given at MIGS 2011) | Depth after a turn, kinds of collision, the level editor, and drawing. See slides 12 to 25. |

Where our game differs:

- **Depth matters more here.** FEZ can move the player in depth freely, because the flat view hides it. Here her lane decides where her ink goes, so moving her has a cost.
- **Ink has its own rule.** Shots and blasts paint any edge that shows, even on a wall she walks in front of. That is how she reaches walls in other lanes.
- **She can end up hidden, and so can Gomez.** The first post says he always stays visible, but the talk adds an exception: a turn can leave him behind things. FEZ then shows a silhouette, limits what he can do, and lets the player walk back out. Our usual rules do much the same. FEZ depth does the same.
- **Most of our blocks are solid from every side.** In FEZ most platforms are top-only, and blocks solid from every side are rare. It also has background blocks that nothing collides with, and small things like grass that can pass in front of the player. Our **background** blocks can do both.

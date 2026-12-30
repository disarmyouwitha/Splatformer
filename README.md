# Splat-Former — Movement Lab (v0.1)
An original 2.5D fluid-traversal platformer prototype. All meshes, level layouts and UI are original procedural assets. No Nintendo assets or names are embedded in the game art.

## Current build
- FriendAlias 2D uses the intact original frames and weapon poses, with corrected frame bounds. Turn her on with the checkbox in Tune.
- Bombs inherit horizontal movement velocity. Hostile surface ink slows the player and can lower health to 70 HP. At or below 70 HP, surface ink deals no further damage.
- A campaign of eight levels, each built as a 3D room you can turn in quarter turns, then the Four Corners bonus level. FEZ follows Four Corners in the shared level picker.
- A 3D block editor for every level, with monsters, crates, doors, eggs, bomb targets, sewer drains, shared server saves and playtesting.
- Friendly-ink swim form ducks incoming projectiles; drones remember the last visible position for 2.5 seconds and then lose track.
- Ink travels briefly in a straight line, slows into a falling arc, and sheds droplets to paint a swimmable path.
- Squid roll: reverse direction and jump while swimming in friendly ink, or flick away from an inked wall and jump. A fresh reverse jump is available immediately after landing on friendly ink at swim speed; airborne jump presses are never queued, and roll aim follows the landing direction. FriendAlias has eight generated axial-spin frames.
- Wall swim: climb at regular speed; hold jump to slide slowly while charging or use vertical input to creep. A charged surge provides one second of armor at its crest and a reduced jump above the ledge.
- The primary ink spray uses a velocity-shaped, smoothly merged fluid rendering; falling trail coverage is simulated on the existing paint cells.

## Run
```sh
npm ci
npm run dev
npm test
npm run build
```

## Controls
A/D to move; arrow keys aim in eight directions like the right stick; Left Shift to enter fluid form; Space or Right Shift to jump; W/S to swim vertically along friendly ink; hold Space on a friendly wall to charge a surge and release to launch. Mouse aims; hold left mouse button or Enter to spray. Hold R or apostrophe to preview a bomb throw and release to throw (R on controller). B on the keyboard returns to the latest checkpoint; Escape pauses. Q and E turn the room a quarter turn; living monsters on screen can hold the view. Click **TUNE** (or press **T**) for live movement tuning, the camera views and the ink color. Press Up or diagonal Up in squid form to grab and climb friendly ink on a top-only wall. Rolls need that threshold to catch a wall in another lane. Once attached, hold Jump to charge a surge and release to launch, even with a neutral stick. Hold Down and press B to drop to a lower surface on your side of the wall (Down + Jump on keyboard). The Zoom slider and D-pad share a 20–1000% range. Save as level default stores the current view’s zoom on this device. Up + Jump assist is off by default. Enable it in Jumps to add 0.2 m to the base jump height while holding Up at takeoff. Settings are saved locally, and Copy settings exports the current values as JSON. On touchscreens, drag the left thumb to move and tilt down to swim. Tap the right thumb to jump, hold and drag to fire, or hold still on an inked wall and release to surge. Hold and drag the bomb button to aim.

## Perspective, collision and ink

- **Rendering.** Camera depth determines what covers what. When opaque geometry covers the runner, the side view can show a silhouette. A quarter turn changes the projection. The Turn pivot setting changes camera framing only. Both pivots use the same movement, turn clearance, ink, and monster activation rules. A grounded turn keeps the same world position when the runner still has clear support. Otherwise it tries a clear block center or the closest clear spot on that floor. Nearby monsters can lock turns.
- **Movement.** **Collapsed contacts** give aligned walls priority by their visible edge instead of proximity to the runner’s lane. They apply to both camera pivots. Side entry uses the runner’s current depth. A lane in front of a wall stays open, including when it steps down to a lower floor. A wall that intersects the lane stops the runner at its edge. Ordinary walking and landing keep the current floor and depth while it still supports the runner. Approaching a wall can change the lane as described below. An open edge can lead into a fall. Releasing squid form beneath a low solid ceiling draws the squid in front while keeping her floor and lane. Opaque top-only ledges can still obscure the runner. Standing up requires headroom in the collapsed gap. Solid ledges can hold her in squid form, and top-only ledges let her stand through their underside.
- **Painting and climbing.** A shot travels at its firing depth. Front-plane ink can hit exposed edges projected from either side of the firing lane. Falling ink can coat exposed roofs. Ink fired from behind a wall stays in its lane. Front-plane presentation can show paint from multiple lanes, and aligned edges can share ink coverage. A climb still needs reachable friendly ink. In the collapsed side view, projected solid ledges stop both squid climbs and jumps. A grip that reaches across lanes also needs clear space between the squid and the wall throughout the climb. If a shot, bomb or blast looks like a hit in the current view, it is one, whatever the depth. That includes crates, the locked door and bomb targets. Bombs hit whatever is in the way on screen, and where the runner goes after the throw makes no difference. Monsters only walk into walls in their own lane. Upward player shots can hit exposed undersides and side faces of projected ledges. A ceiling in the firing lane also stops the shot. Ink skips buried seams, including projected joints where a touching neighbor reaches the same front edge. A face that sticks out toward the camera remains exposed.

### Depth rules

These rules adapt the three depth corrections in [Behind Fez: Collision and Physics](https://theinstructionlimit.com/behind-fez-collision-and-physics) to the Inkling's movement in a fixed side view.

1. **Stay visible.** If the next step would take the Inkling behind a block, prefer a clear route in front. Check the projected outline of both full and top-only blocks.
2. **Stay supported.** A sideways detour needs connected ground and room for the Inkling to reach the new lane. When a projected landing needs a different floor, prefer the nearest usable floor to the camera.
3. **Keep the current depth otherwise.** If the Inkling is visible and her floor still supports her, keep her lane. A closer floor alone is no reason to move her.

**Exceptions and limits**

- A turn preserves the world position when it fits. The new view can put a wall in front of the Inkling and show her silhouette. If she would overlap a solid or lose support, the turn can move her to a clear spot on the same floor.
- Ordinary jumps, rolls and wall climbs use their own contacts. A projected landing can change lanes when the selected floor misses the current depth. The game can place her inside that floor's edge for stability. An open edge can still lead to a fall.
- Down + B deliberately chooses a landing lane. Respawns use the spawn or checkpoint. Surfacing under a solid ledge can draw the squid in front while keeping her physical lane.
- A blocked foreground route can leave the Inkling in silhouette. The approach check looks ahead to the corner. It does not plan a route across the entire level.

### Camera-side routing

When the grounded Inkling walks or swims sideways toward an opaque block, **prefer the clear, reachable lane closest to the camera**. Apply this to both full and top-only collision, from either direction and with either camera pivot. Check before the body reaches the corner. A route needs a connected floor at the current height, room to move sideways in depth, and clearance past the edge. Keep the lane if she already clears the block in front.

**Tune → Movement → Minimize depth shifts around walls** is off by default. Turn it on to take the smallest clear step toward the camera instead of moving to the frontmost reachable lane. Both choices keep an already clear lane. This experiment applies to grounded wall approaches only.

A top-only block can hide the Inkling, so its outline matters when choosing a route. Its sides still allow passage. If no foreground route is available, she can pass behind it or through its side. A full block stops her when it intersects her lane. A clear lane behind it remains usable.

For a level check, approach the purple block in FEZ from the right with the blue floor open in front. Walk left and verify that the Inkling stays visible through the crossing with either collision setting. Then block the approach to the foreground lane and check the side behavior. Keep this priority in [Room.walkAroundWall](src/room.ts).

### Down + B landing rules

Hold **Down** and press **B** on the ground (Down + Jump on keyboard). The game chooses a depth before the fall starts. Both camera pivots use the same [drop rules](src/runner-depth.ts). Walking off an edge uses ordinary falling and landing.

1. **Find floors below.** Look for solid, non-glass surfaces that overlap the Inkling's width in the side view. Try the highest first. At equal heights, try the one with the nearest front edge first.
2. **Stay behind a wall that already hides her.** If a wall between her and the camera overlaps her body, keep the landing behind it. Start at her current depth and move only as far as needed to fit on the floor.
3. **Otherwise, try the camera-facing edge first.** The landing must clear the platform she leaves and sit in front of every other visible solid wall overlapping the fall in the side view. Allow 0.39 m on each side of her center for body clearance.
4. **Keep the far edge as a fallback.** It must still clear those other walls. A lower landing on the camera side takes priority over a higher far-edge landing.
5. **Check the space to land.** Solid obstacles can block the descent. Standing needs 1.15 m of clearance, while a squid can fit through a 0.4 m gap. If no route qualifies, the Inkling stays put and the button press is consumed. A successful drop keeps the chosen lane through landing.

When building a bridge between towers, test from both roofs in the same view. From the nearer tower, the bridge can be a valid far-edge landing in front of the farther tower. From the farther tower, the nearer tower can block the same drop if it overlaps the descent. The stage center marks the camera pivot and has no role in choosing a landing.

## Inkling Girl
Inkling Girl uses her own skinned model and squid form. Inkling-Native.clip holds the baked joint poses, Inkling-Weapons.glb holds the rifle and weapon sockets, and the workshop clips drive running and enemy ink. Tune has a checkbox for the 2D FriendAlias character.

## Level editor
Open **Editor** in the game toolbar. It opens the level you are playing in the block editor. Place and drag blocks, monsters and objects; use Select to click a face and set its inkability. Drag with Select in Blocks or Surfaces to pan. The arrow keys pan, WASD orbits in 3D, and A/D turns the flat view. On controller, D-pad Up/Down zooms, Left/Right turns 90°, and Y centers the camera on the spawn in a straight-on orthographic side view. The orbit and pan controls stay active. The editor opens in Surfaces and shows the game’s panel textures. Add block places a new object and selects it. Each placement stays separate until you combine it. In Blocks, select individual grid cells. Surfaces and saving automatically join compatible adjacent cells without filling gaps. In Surfaces, select one shape in 3D and drag the arrows to move it. Half-block snap moves arrows by half of the active block size. Clear it for whole-block steps. Turn off Snap height to grid for free vertical movement, or enter the top height directly. Move surfaces through each other to make an inset ledge. Overlapping surfaces keep their own geometry and collision settings. Shift-click to select more shapes. Select a source, choose Clone texture and click a target to copy its panel design. Combine replaces selected surfaces with one box. The editor asks before filling gaps or applying the first selection’s settings. Keep separate preserves a boundary when saving. Use Resize in whole blocks in Surfaces. Pull an arrow to add layers or push it to remove layers in steps of the active block size. The opposite face stays in place, including on half-offset surfaces. Top-only surfaces support landings from above and allow sideways passage at any depth. Opaque faces still hide the overlapping part of the runner in side view. A level holds one locked door and one key, which sits in a crate.

**Editing monsters and objects.** Choose **Monster** or **Object** and click the existing model. The **Select** brush targets geometry. Orbit the camera if a wall hides the model. Drag the model onto a platform to move it. Use **Delete** in its panel, or press Delete or Backspace. For a monster, drag either patrol arrow to set that end of its range, or choose **Stand still** or **Whole platform**. Golden eggs use the Object brush.

New levels start with 1 × 1 × 1 m cubes. Use the **1 m cube blocks** checkbox to change an existing level’s grid. Existing geometry stays in place. Compatible adjacent cubes bake together, and Blocks mode lets you edit the individual cubes again after reloading. Overlapping pieces or geometry off the selected grid can remain as exact surfaces. Select one in Surfaces and use **Snap to blocks** to fit it to the grid. This can widen the footprint and round its height so it can be edited in Blocks mode. In cube levels, newly placed spawn points, checkpoints, drains, monsters and objects use a 1 m footprint on the roof. Spawn pads and drain models fit that footprint. Dragged monsters and objects keep their chosen cube lane. Grounded turns check clearance in 3D so a projected wall across a depth gap does not block centering.

**Save as…** creates a named copy in this browser, available in both level pickers. **Playtest** previews the current draft privately. **Save to World** publishes just the selected level. Fresh game and editor tabs load the published world.

Each level is one JSON file, numbered 0 to 9, served directly by Nginx. Only authenticated PUT requests can replace it. Initialize a new server with `node --experimental-strip-types scripts/seed-world.mjs /var/lib/splatformer/world`, grant the Nginx worker write access to that directory, create `/etc/nginx/splatformer.htpasswd` with htpasswd, and include `server/world-route.conf` in the HTTPS site. The seed script leaves existing levels alone. A server set up before the side-scrolling levels were retired needs `scripts/renumber-world.mjs` once, before the seed script: it backs up the old files and moves the rooms to their new numbers. The files are outside the build directory and survive deployments. The game's own copies are in `levels`. **Save to World** on the local dev server writes there, so commit those files to share a level. Deployed servers keep their own copies, and the game uses the ones it was built with if they can't be reached.

## Architecture
- `src/physics.ts`: deterministic 120 Hz AABB collision solver, 0.4-world-unit paint cells on each physical face, acceleration, momentum, wall charge, paint sampling and ray/face intersection.
- `src/maps.ts`: the levels. `src/room-shape.ts`: a level as a turnable room, with every block in each of its four views. `src/room.ts`: that room with its ink.
- `src/runner-step.ts`: one step of the runner in a room. The game and the tests both move her with it. `src/runner-depth.ts`: what she can touch from her depth, and the few moves that change it. Her depth is `z` on her `State`.
- `src/corner-editor.ts` starts the block editor, `src/editor/` holds its parts and `src/corner-blocks.ts` works on the drawing. Every edit goes through `src/editor/draft.ts`, so it can be undone.
- `src/main.ts`: the main loop: one step of the game, and one drawn frame.
- `src/game/`: what the main loop runs. `state.ts` holds the values that several parts change. `arena.ts` is the level as it stands and `level.ts` builds it. `input.ts` knows what is pressed and `controls.ts` what each button does. `runner.ts` moves the runner and `runner-pose.ts` poses her. `turn.ts` turns the room and `camera.ts` points the camera. `contacts.ts` lists the blocks things can touch. `aim.ts`, `weapons.ts`, `enemies.ts`, `launch.ts`, `effects.ts`, `look.ts` and `hud.ts` do what they are named after. Imports only go one way; keep it so.
- `src/actors.ts`: the player's character and which animation it plays. `src/friend-alias.ts`: the 2D FriendAlias character.
- `tests/`: deterministic tests of the physics, rooms, levels, ink, enemies and input. Run them with `npm test`.

The Models Resource listing for Splatoon 2 Inkling (https://models.spriters-resource.com/nintendo_switch/splatoon2/asset/312535/) lists FBX, DAE and texture assets and a Nintendo copyright notice. It is not an open licensed asset pack. Neither the archive nor its assets are included. Rig/animation availability was not verified directly.

Known limitations: single-player only. Browser smoke test and deterministic physics tests do not replace a full playthrough or device performance testing.

## v0.2 — Street-color lab
- Original illustrated anime-style character sprites and fluid form (six cropped WebP poses) rendered as planes in the 3D space. This is a sprite-based visual experiment rather than a skeletal cel-shaded model.
- Responsive movement-facing direction, inkable left practice wall, and backwards surge with an initial ballistic launch window. Hold Shift + W on the left wall, charge Space, and hold D while releasing Space to launch away.
- Friendly ink visually submerges the player; the moving surface wake replaces the visible sprite while swimming. 
- Screenprinted panels, textured ink drips, warehouse backdrop, and refreshed HUD. No game assets from an existing title are used.
- Seven deterministic tests cover both wall orientations, forward/away surges, boundary collision, paint and falling.

## v0.3 — Controller support
Native browser Gamepad API support (standard positional mapping). Nintendo Switch Pro controller: left stick moves/climbs; right stick aims in 360 degrees (last aim retained when released); ZL fluid form; ZR ink fire; B (bottom face button) jump/charge/release; + pause/resume/start; − reload checkpoint. D-pad up and down zoom in and out, and D-pad right goes back to the normal side view, zoom and South heading. In the over-the-shoulder view, which is in Tune, the left stick moves forward and back. Y and A turn the room left and right. X switches between the side and ¾ views. In squid form on a painted wall, up and down climb and descend. Keyboard and mouse remain available; prompts change with input activity. A connected status indicator shows whether the browser supplies the standard mapping. Non-standard raw-mapped pads may need additional mapping work. Press a button after opening the game to let the browser expose the device. Includes stick dead zones and edge-triggered jump/pause/reload; disconnect cancels a charged surge. Twelve automated tests passed; physical Mac/Windows controller hardware still needs end-user testing.

### Character Render Lab (v0.4)
Open /render-lab.html to compare the same rigged 3D model in PBR, three-band toon, and VRM MToon shading. Camera, illumination, and procedural pose controls are independent from gameplay. The movement lab still uses its existing sprite renderer. Swimming toward a friendly inked wall now initiates a climb without requiring up input; down still takes precedence.

Third-party demonstration asset: Sendagaya Shibu (VRoid beta AvatarSample 1, pixiv), CC0, original model metadata retained. Source: https://github.com/madjin/vrm-samples/blob/master/vroid/beta/Sendagaya_Shibu.vrm . Official sample information: https://vroid.com/en/studio/sample-models . This stand-in is not the game's character design.

### Render lab motion revision
Corrected signed VRM 0 normalized knee flexion and hip swing for run/jump. The pose cadence control lets the 3D animation be sampled at 8/12/24 Hz or continuously while the renderer and camera retain their normal refresh rate. This is still a procedural test, not a production animation set.

### Movement lab character (v0.6)
The CC0 Sendagaya Shibu VRM now loads into gameplay using its native MToon materials. Character motions are authored procedural joint poses blended across idle, walk, run, ascent, descent and landing; a two-joint arm solve follows the gameplay aim and a separate stylized sprayer. Blink, recoil, turning and a compact animated cuttlefish-inspired fluid model are included. The original runner sprite remains a load-failure fallback. All collision dimensions and ink mechanics are unchanged. Press C for an optional closer character inspection camera. These animations are prototypes, not mocap or production animation clips; a suitable licensed VRM replacement can use the same normalized humanoid rig.

### v0.7 — Mouse chord and 2D style experiments
- Hold both left and right mouse buttons to jump or charge a wall surge; releasing either releases the chord. Space and controller jump remain equivalent sources. A 65 ms left-button grace period prevents immediate firing when forming a chord; shooting resumes after both buttons have been released.
- Reverse surge is temporarily disabled. Charged wall release returns to the standard inward launch.
- Idle/movement weapon points forward; firing turns the visible character to aim, including while moving in the opposite direction.
- Render lab adds graphic ink, manga screentone and low-resolution sprite treatments of the same animated 3D model, plus the earlier actual illustrated sprites as a separate comparison. The latter uses two running frames, not skeletal animation.
- Nineteen automated mechanics/input tests. Physical dual-button mouse input and controller hardware remain to be tested by the player.

### v0.8 — Live graphics switcher
Anime/MToon remains the default. Use the Style dropdown or V to cycle MToon, Graphic Ink, Pixel Sprite, Manga and Illustrated 2D with no physics reset. The first three alternate image-processing looks style the entirety of the 3D scene. Manga maps friendly paint toward dark ink and warm hostile paint toward light diagonal hatching; HUD stays readable. The Render Lab adds Risograph, Film Noir, Neon Etching and Storybook. The new illustrated motion sheet includes eight running and eight jump/landing poses, generated to match the original character art; gameplay chooses poses from velocity and landing state. The baked gun pose is not independently aim-rigged, unlike the VRM character. This is a first animation pass rather than hand-polished frame-by-frame animation.

### v0.9 — FriendAlias guest sprite
The original user-supplied FriendAlias Inkling sprite sheet is preserved byte-for-byte in `public/characters/friendalias/original.webp` in the owner-private project, with permission represented by the user. Runtime UV windows and a cyan chroma key display the source frames without repainting or modifying the file. The Style selector and V hotkey select the guest character. Idle, walking, shooting, walking+shooting, jump, fall, touchdown and squid transformation/swim use 50 source poses; the shader-based camera styles and default MToon character are unchanged. The guest weapon is drawn in the pose and cannot rotate independently. The second squid reference is not bundled. Credit is displayed in both labs. Remove the guest asset and its reference before releasing publicly without separate rights clearance.

### v0.10 — Chroma Works: illustrated movement chamber
The 2D sprite presentation is now the movement lab default, with the existing render-style options retained. Original generated industrial background and material textures are rendered on orthographic parallax planes; paint coverage uses the existing physics cells with new irregular ink edges, drips and printed highlights. Foreground geometry, enemy art, particles, aim effects and the HUD use a consistent graphic industrial style. The course and movement simulation are unchanged. Twenty-six regression tests pass; the browser smoke test is not a substitute for a full gameplay or controller test.

### v0.10 GitHub checkout (historical)
The complete v0.10 Chroma Works source and assets are included here, with the FriendAlias sheet credited and used with written permission as represented by the repository owner. The CC0 VRM is stored in three binary parts solely due to transfer size limits; npm ci, npm run dev and npm run build automatically reconstruct the byte-identical asset. No separate download is required. The live private Site remains unchanged.

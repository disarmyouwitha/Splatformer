# Splat-Former — Movement Lab (v0.1)
An original 2.5D fluid-traversal platformer prototype. All meshes, level layouts and UI are original procedural assets. No Nintendo assets or names are embedded in the game art.

## Current build
- FriendAlias 2D uses the intact original frames and weapon poses, with corrected frame bounds. Preview the animations in the Render Lab. The illustrated prototypes are retained in the repository for possible future work.
- Bombs inherit horizontal movement velocity. Hostile surface ink slows the player and can lower health to 70 HP. At or below 70 HP, surface ink deals no further damage.
- Spiral Test Chamber ships with the edited layout saved in the level editor.
- A visual level editor for all eight courses, with draggable ledges, resize handles, optional grid and snapping, undo/redo, shared server saves, JSON import/export, and playtesting.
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
A/D to move; arrow keys aim in eight directions like the right stick; Left Shift to enter fluid form; Space or Right Shift to jump; W/S to swim vertically along friendly ink; hold Space on a friendly wall to charge a surge and release to launch. Mouse aims; hold left mouse button or Enter to spray. Hold E or apostrophe to preview a bomb throw and release to throw (R on controller). R on the keyboard returns to the latest checkpoint; Escape pauses. Click **TUNE** (or press **T**) for live movement tuning. Settings are saved locally, and Copy settings exports the current values as JSON. On touchscreens, drag the left thumb to move and tilt down to swim. Tap the right thumb to jump, hold and drag to fire, or hold still on an inked wall and release to surge. Hold and drag the bomb button to aim.

## Inkling Girl
Inkling Girl uses her own skinned model and squid form. Inkling-Native.clip holds the baked joint poses, Inkling-Weapons.glb holds the rifle and weapon sockets, and the workshop clips drive running and enemy ink. Press Shift+F to toggle the FriendAlias sprites.

## Level editor
Open **Editor** in the game toolbar. Place a crate or a locked door by dragging from Objects onto a platform. Select a crate and check **Contains the key** to move the key to it, or choose the crate in the door inspector. Each course supports one door, one key and up to 60 crates. Objects move with their ledges.

**Playtest** previews the current draft privately. **Save to World** publishes just the selected course. Fresh game and editor tabs load the published world. **Load old browser draft** recovers edits made before shared saves were introduced. JSON export and import are optional.

Each world course is one JSON file, served directly by Nginx. Only authenticated PUT requests can replace it. Initialize a new server with `node --experimental-strip-types scripts/seed-world.mjs /var/lib/splatformer/world`, grant the Nginx worker write access to that directory, create `/etc/nginx/splatformer.htpasswd` with htpasswd, and include `server/world-route.conf` in the HTTPS site. The seed script leaves existing courses alone. The files are outside the build directory and survive deployments. The local dev server uses a separate folder, `.world-data`. Its level files are committed, so commit them after **Save to World** to share a level. Deployed servers keep their own copies.

## Architecture
- `src/physics.ts`: deterministic 120 Hz AABB collision solver, 0.4-world-unit paint cells on each physical face, acceleration, momentum, wall charge, paint sampling and ray/face intersection.
- `src/main.ts`: Three.js orthographic rendering, surface visualization, world and checkpoint data, enemies and projectiles, inputs, HUD.
- `src/actors.ts`: Shared character motion and original FriendAlias sprite atlas.
- `src/variant-atlas.ts`, `src/arm-rig.ts`: Archived illustrated character prototypes and animation assets, indexed by `scripts/index-character-variants.py` (Pillow, NumPy, SciPy).
- `tests/physics.test.ts`: five deterministic mechanics tests.

The Models Resource listing for Splatoon 2 Inkling (https://models.spriters-resource.com/nintendo_switch/splatoon2/asset/312535/) lists FBX, DAE and texture assets and a Nintendo copyright notice. It is not an open licensed asset pack. Neither the archive nor its assets are included. Rig/animation availability was not verified directly.

Known limitations: desktop keyboard/mouse only, graybox level, single-player only, simple static enemies, discrete paint cells, procedural animations. Browser smoke test and deterministic physics tests do not replace a full playthrough or device performance testing.

## v0.2 — Street-color lab
- Original illustrated anime-style character sprites and fluid form (six cropped WebP poses) rendered as planes in the 3D space. This is a sprite-based visual experiment rather than a skeletal cel-shaded model.
- Responsive movement-facing direction, inkable left practice wall, and backwards surge with an initial ballistic launch window. Hold Shift + W on the left wall, charge Space, and hold D while releasing Space to launch away.
- Friendly ink visually submerges the player; the moving surface wake replaces the visible sprite while swimming. 
- Screenprinted panels, textured ink drips, warehouse backdrop, and refreshed HUD. No game assets from an existing title are used.
- Seven deterministic tests cover both wall orientations, forward/away surges, boundary collision, paint and falling.

## v0.3 — Controller support
Native browser Gamepad API support (standard positional mapping). Nintendo Switch Pro controller: left stick moves/climbs; right stick aims in 360 degrees (last aim retained when released); ZL fluid form; ZR ink fire; B (bottom face button) jump/charge/release; + pause/resume/start; − reload checkpoint. D-pad up toggles shoulder view and down toggles directional camera. In shoulder view, push the left stick up to move forward or down to back up. With directional camera on, forward and back also turn the camera after the configured delay. In directional side view, up moves right and down moves left. W/S and ↑/↓ work too. In squid form on a painted wall, up and down climb and descend. D-pad left and right orbit by −45° and +45°. Y resets the camera to 0° orbit and tilt. X swaps weapons. Keyboard and mouse remain available; prompts change with input activity. A connected status indicator shows whether the browser supplies the standard mapping. Non-standard raw-mapped pads may need additional mapping work. Press a button after opening the game to let the browser expose the device. Includes stick dead zones and edge-triggered jump/pause/reload; disconnect cancels a charged surge. Twelve automated tests passed; physical Mac/Windows controller hardware still needs end-user testing.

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

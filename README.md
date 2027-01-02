# Splat-Former

A browser platformer about swimming through your own ink. Each level is a 3D room played from the side: turn it a quarter and the same blocks line up differently, as in FEZ. Built with TypeScript, three.js and Vite. Single-player.

- [Depth rules](docs/depth-rules.md): how the runner, ink and combat treat depth. Read this before changing movement.
- [Level editor](docs/level-editor.md): how to build and edit levels.

## Run it

```sh
npm ci
npm run dev     # the game, on the address Vite prints
npm test        # physics, rooms, levels, ink, monsters, input
npm run build   # type-check, then build into dist/
```

| Page | What it is |
| --- | --- |
| `/` | The game. `/?map=8` opens a level by its number. |
| `/corner-editor.html` | The level editor. `?level=8` opens a level by its number. |
| `/render-lab.html` | Characters, animations, lighting and inks, outside the game. |

## How the game works

- **Ink.** Shots fly straight, then slow and fall, and paint what they hit. Friendly ink is for swimming, healing and hiding. Hostile ink slows the runner and wears her down to 70 HP. Standing in it never takes her lower.
- **Walls.** In squid form she climbs friendly ink. Holding jump on a wall charges a surge, which gives brief armor.
- **Squid roll.** Reverse and jump while swimming, or flick away from an inked wall and jump.
- **Turning.** The room turns in quarters. It turns at any time, unless it is locked in Tune.
- **Hits.** If a shot or a blast looks like a hit in the current view, it is one, whatever the depth. A bomb in flight moves like the runner: it passes in front of walls, not behind them.
- **Dying** brings her back at the last checkpoint she reached, or at the start if there is none yet.
- **Keys.** Any key opens any locked door, and is used up. She keeps the keys she holds when she dies.
- **Exit.** The launch pad opens when its guard is beaten, its bomb target hit or every locked door opened. An exit with none of those needs every checkpoint.

## Controls

| Action | Keyboard and mouse | Switch Pro controller |
| --- | --- | --- |
| Move, climb | A/D and W/S, or the arrow keys | Left stick |
| Swim | Left Shift | ZL |
| Jump, charge a surge | Space, or both mouse buttons | B |
| Jump only | Right Shift | |
| Aim | Mouse | Right stick |
| Fire | Left mouse button or Enter | ZR |
| Bomb: hold to aim, release to throw | R or ' | R |
| Drop to a floor below | Down + jump | Down + B |
| Turn the room | Q / E | Y / A |
| Side or ¾ view | | X |
| Zoom | Slider in Tune | D-pad up / down |
| Reset the camera | | D-pad right |
| Next render look, next ink style | V, menu | L3, R3 |
| Closer camera | C | |
| Back to checkpoint | B | |
| Depth debug on or off | Checkbox in Tune | D-pad left |
| Switch depth rules: FEZ, OURS, FINAL | **Depth** in Tune | − |
| Copy a depth report | Button in Depth debug | Screenshot |
| Pause and show all controls | Esc | + |
| Tune | T | |

On a touchscreen, drag the left thumb to move and tilt it down to swim. Tap the right thumb to jump, hold and drag it to fire, or hold still on an inked wall and release to surge. Hold and drag the bomb button to aim a bomb.

**Tune** changes movement, camera, ink color and character while you play. It also turns on the over-the-shoulder view and the 2D FriendAlias character. Settings stay in the browser. The defaults are in `src/physics-tuning.ts`.

## Find your way in the code

The rules are in `src/sim`. They are plain data and what happens to it, and they run without the page or Three.js. `src/game` reads that data and draws it, plays the sounds, and passes on what the player presses.

Start with these:

| File | What it does |
| --- | --- |
| `src/main.ts` | The main loop: it runs the steps and draws the frames. |
| `src/sim/step.ts` | One step of the game. |
| `src/sim/campaign.ts` | Opening a level, the super jump to the next one, and the end of the campaign. A level without checkpoints has no exit. |
| `src/sim/state.ts` | Everything that changes during play, and the news the rules announce. |
| `src/placed.ts` | How things keep one place in the world while the view turns. |
| `src/runner-step.ts` | One step of the runner. The game and the tests both use it. |
| `src/runner-depth.ts` | What she can touch from her depth, and the moves that change it. |
| `src/physics.ts` | Speed, collisions, wall charge and paint cells. 120 steps a second, always the same result. |
| `src/room-shape.ts` | A level as a room, with every block in each of the four views. |
| `src/room.ts` | That room with its ink. |
| `src/ink-stamp.ts` | A stroke of ink, on one side of one block. |
| `src/sim/contacts.ts` | What the runner, ink and bombs, and monsters can each touch. |
| `src/maps.ts`, `src/world.ts` | The list of levels, and loading and saving them. |

Then by area:

| To change | Look in |
| --- | --- |
| Buttons and keys | `src/game/input.ts` (what is pressed), `src/game/controls.ts` (what it does), `src/gamepad.ts` |
| Camera and turning | `src/sim/turn.ts` (the rules), `src/game/turn.ts`, `src/game/camera.ts`, `src/view-turn.ts` |
| Shots and bombs | `src/sim/weapons.ts`, `src/ink-flight.ts`, `src/bomb.ts`, `src/bomb-depth.ts`. Drawn by `src/game/projectiles.ts` |
| How she holds her weapon | `src/weapon-pose.ts` |
| Monsters | `src/sim/enemies.ts`, `src/enemy-stats.ts`, `src/enemy-tactics.ts`. Drawn by `src/game/monsters.ts` |
| Crates, keys, doors, drains | `src/sim/props.ts`, `src/sim/drain.ts`. Drawn by `src/course-props.ts`, `src/sewer-drain.ts` |
| What the player sees and hears when something happens | `src/game/news.ts` |
| How ink looks | `src/game/paint.ts`, `src/room-ink.ts`, `src/ink-material.ts` |
| The character | `src/actors.ts`, `src/game/runner-pose.ts`, `src/friend-alias.ts` |
| Building a level's scenery | `src/game/level.ts` |
| Level editor | `src/corner-editor.ts` starts it, `src/editor/` holds its parts, `src/corner-blocks.ts` turns blocks into level data |
| Render Lab | `src/render-lab.ts` |

Most files say what they are for in their first lines.

### Keep it this way

- The runner moves through `advanceRunner` only, in the game and in tests. Use it in new tests too.
- Nothing in `src/sim` may reach Three.js or the page. A test checks this. If the rules need something from the page, pass it in with the player's input.
- Things keep one place in the world. Never convert a position by hand when the room turns.
- Ink gets onto a block through `Room.splat` only. The cells on a block are worked out from the strokes, so never write to them.
- Her depth is `z` on her `State`. Only `moveToLane` in `src/runner-depth.ts` changes it during play.
- What she can touch depends on where she stands. What ink, bombs and monsters can touch depends on where they are, not on her. Keep those lists apart.
- Every edit in the level editor goes through `src/editor/draft.ts`, so it can be undone.
- Imports go one way. Avoid circles.

## Levels

Each level is one file in `levels/`, numbered from 0:

| Files | Levels |
| --- | --- |
| 0–7 | The campaign |
| 8 | Four Corners, the bonus level after the campaign |
| 9–12 | Free play, from the level menu |
| 13 | FEZ LAB, one station for each thing **FEZ depth** changes |
| 14 | PIVOT TOWER, a compact level for comparing the two **Turn pivot** settings |
| 15 | MONSTER WALLS, for trying turns with monsters around (**Turn freely around monsters** in Tune) |
| 16 | PAINT YARD, a 120 m square with 20 m walls and no exit, for painting a lot |
| 17 | NEW_FEZ, free play |
| 18 | FINAL LAB, one station for each thing that sets the FINAL depth rules apart |
| 19 | LEDGE LAB, every way to meet a ledge at head height |

On your own computer, **Save to World** in the editor writes straight to these files. Commit them to share the level. **Save as…** keeps a copy in that browser only.

To add a numbered level, add the file, list it in `src/maps.ts`, and allow its number in `server/world-route.conf`.

## Put it on a server

The game is the static `dist/` folder. The server keeps its own copy of the levels outside that folder, so deploying a new build does not change them. If they can't be reached, the game uses the ones it was built with.

First time:

1. Fill the levels folder: `node --experimental-strip-types scripts/seed-world.mjs /var/lib/splatformer/world`. It leaves existing levels alone, so run it again after adding levels.
2. Let Nginx write to that folder.
3. Create the editor password file `/etc/nginx/splatformer.htpasswd` with `htpasswd`.
4. Include `server/world-route.conf` in the HTTPS site. Reading is open, and saving needs the password.

A server from before the side-scrolling levels were retired needs `scripts/renumber-world.mjs` once, before step 1. It backs up the old files first.

## Credits and rights

- **FriendAlias** drew the 2D Inkling sprite sheet, in `public/characters/friendalias/`. It is used with permission, as stated by the repository owner. Get separate clearance before a public release, or remove it.
- **Raivo** made Cute Spawn Animation, which the death burst is adapted from.
- **kakignu** wrote the Switch 2 Pro USB start-up sequence (MIT, in `licenses/`).
- The 3D Inkling, weapon and monster models and the motion clips were supplied from outside this project. Their sources and licenses are not recorded here. Splatoon and its characters belong to Nintendo, so sort out the rights before a public release.

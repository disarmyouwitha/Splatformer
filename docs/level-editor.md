# Level editor

Click **Editor** in the game to open the level you are playing, or go to `/corner-editor.html`. Every edit can be undone, and the draft stays in the browser until you save or discard it.

## Look around

| | Mouse and keyboard | Controller |
| --- | --- | --- |
| Pan | Arrow keys, or drag with Select | Left stick |
| Turn the camera | WASD | Right stick |
| Turn 90° | A / D in a flat view | D-pad left / right |
| Zoom | Mouse wheel | D-pad up / down |
| Straight-on view of the spawn | | Y |

The four small pictures show what the player sees from each side. Click one to edit in that flat view.

## Two ways to edit

**Surfaces** is for shapes. Select one in 3D, then:

- Drag its arrows to move it. **Half-block snap** moves it by half a block at a time.
- Turn on **Resize in whole blocks** to make the arrows add or remove layers. The opposite face stays put.
- Turn off **Snap height to grid** to move it freely up and down, or type the top height.
- Shift-click to select more shapes. **Combine** makes them one box, and asks before it fills gaps or changes settings.
- **Keep separate** stops a shape from joining its neighbors when you save.
- **Clone texture** copies the panel design to the next shape you click.
- **Top-only collision** lets the player land on it from above and pass through it from the side.
- The checkbox named after the selected face sets whether that face takes ink.

**Blocks** is for single grid cells. Touching blocks of the same kind join by themselves in Surfaces and when you save. Gaps are never filled.

New levels use 1 × 1 × 1 m cubes. **1 m cube blocks** changes the grid of an existing level without moving what is there. Shapes that are off the grid, or overlap others, stay as exact surfaces. **Snap to blocks** fits one to the grid so you can edit it in Blocks, which can make it wider and round its height.

## Monsters and objects

- Pick **Monster** or **Object**, then click a model to select it. Select only picks blocks. If a wall is in the way, turn the camera.
- Drag a model onto a platform to move it. Press Delete to remove it.
- For a monster, drag the patrol arrows to set how far it walks, or choose **Stand still** or **Whole platform**.
- Crates, golden eggs, the locked door and bomb targets are objects. A level holds one locked door and one key, and the key sits in a crate.
- **Sewer drain** drops one to three monsters after the player turns the room.

## Camera

Each level can choose how its side view opens. This is set in the game, not in the editor:

1. Open the level and go to **Tune → View**.
2. Choose the **Turn pivot** and the **Zoom**. For **Runner**, 100% shows the same amount of the room in every level. For **Level center**, 100% shows the whole room, however big it is.
3. Click **Save camera to level**. On your own computer this writes the file in `levels/`, so commit it.

A level without a saved camera opens with **Runner** at 100%. Changing the settings without saving lasts until you open a level or reset the camera. Saving a layout in the editor keeps the level's camera.

## Save

| Button | What it does |
| --- | --- |
| **Playtest** | Plays the draft without saving it |
| **Save as…** | Keeps a named copy in this browser, listed in both level menus |
| **Save to World** | Replaces this level for everyone. On your own computer it writes the file in `levels/`, so commit it. |
| **Export**, **Import** | Saves the level as a file, or loads one |

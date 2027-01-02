# Level editor

Click **Editor** in the game to open the level you are playing, or go to `/corner-editor.html`. Every edit can be undone, and the draft stays in the browser until you save or discard it.

## Look around

| | Mouse and keyboard | Controller |
| --- | --- | --- |
| Pan | Arrow keys, or drag with Select | Left stick |
| Turn the camera | WASD | Right stick |
| Turn 90° | Q / E | Y / A, as in the game |
| ¾ view, and back to the side | | X, as in the game |
| Look from the top | | D-pad up |
| Default view: the spawn, from the South | | D-pad right |
| Switch between Select, Block and Erase | 1, 2, 3 | D-pad left |
| Undo | Ctrl+Z | B |
| **Save to World** | | D-pad down |
| Zoom | Mouse wheel | ZR closer, ZL further |

The **compass** in the corner turns with the view. The top of the dial is the way you are looking, and the label names the side you see. The game has the same one.

**Flat view** (F) shows the level as the player sees it, from one side at a time. `[` and `]` change the depth you edit.

## Blocks and their types

There is one kind of block, and its **Type** decides how it behaves:

| Type | What it does |
| --- | --- |
| **Plain** | Solid, and takes ink |
| **Friendly ink**, **Inked wall**, **Enemy ink** | Solid, and starts with ink on it |
| **Steel** | Solid, and never takes ink |
| **Glass** | See-through, and only stops what is in its own lane |
| **Background** | Only a picture. Nothing touches it, and it looks faded, like blocks out of reach. |
| **Ledge**, **Hidden ledge** | One thin layer. The hidden one can't be seen in the game. |

Set the type in either mode. If something is selected, it changes that. Otherwise it is what the **Block** tool places next. Alt-click a block to pick up its type.

**Shapes** is for whole shapes. Select one in 3D, then:

- Drag the shape itself to move it across the floor. Hold **Alt** to raise or lower it. In Flat view, and straight from a side, it follows the mouse both ways. Everything that is selected moves together. Dragging anything else slides the view.
- Drag an arrow to resize it in whole blocks. The opposite side stays put.
- **Half-block snap** moves it by half a block at a time. Turn off **Snap height to grid** to move it freely up and down, or type the top height.
- Shift-click to select more shapes. **Combine** makes them one box, and asks before it fills gaps or changes settings.
- **Keep separate** stops a shape from joining its neighbors when you save.
- **Clone texture** copies the panel design to the next shape you click.
- **Top-only collision** lets the player land on it from above and pass through it from the side.
- The checkbox named after the selected face sets whether that face takes ink.

**Paint** is for single blocks. Drag to paint, and Shift-drag to fill a box. Touching blocks of the same type join by themselves in Shapes and when you save. Gaps are never filled.

Every level uses 1 × 1 × 1 m cubes. Shapes that are off the grid, or overlap others, stay as exact surfaces. **Snap to blocks** fits one to the grid so you can edit it in Paint, which can make it wider and round its height.

## Monsters and objects

- The **spawn**, **checkpoints** and **sewer drains** work the same way: click one with **Select**, drag it to move it, or press Delete. A level always keeps its spawn. Players reach checkpoints in order, and the last one is the exit.
- **Labels** hang above each checkpoint but the exit. Click one to change what it says, drag its arrows to move it, or press Delete to take it away. In Flat view, drag the label itself. Selecting a checkpoint lets you change its label too, and the tip at the top of the screen. The exit has a name and a tip, but no label.
- Click a model with **Select**, or with any tool but Erase, to select it. If a wall is in the way, turn the camera.
- Drag a model onto a platform to move it. Press Delete to remove it.
- For a monster, drag the patrol arrows to set how far it walks. The yellow ones are the patrol across the room, which it walks when seen from the South or North. The blue ones run from back to front, for the East and West. **Stand still** and **Whole platform** set both.
- **Ctrl+C** copies what is selected, and **Ctrl+V** pastes it in the closest free space beside it: shapes, crates, eggs, locked doors, bomb targets, monsters and sewer drains. Paste again for another one. A copied crate keeps its key, a copied door its size. A crate keeps its collision too. What stands on a copied shape stays behind.
- Crates, golden eggs, locked doors and bomb targets are objects.
- Crates are 1 × 1 × 1 m, so they fit side by side. Tick **Top-only collision** on a crate to let the player jump up through it and walk past in front of it. Shots and bombs still hit it. Locked doors are always solid.
- The key sits in a crate. Place a **Key (in a crate)**, or select a crate and tick **Holds a key**. Any key opens any door, and each key opens one. A level needs at least as many keys as doors before you can save it, and its exit opens once every door is open.
- Don't lock a key behind a door if the player could spend their last key on another door first. Only restarting the level gets them out.
- A new door is 1 × 1 m and 2 m tall, so it fits a gap in a wall of blocks. Select it in 3D and drag its arrows to stretch it by whole meters, like a block. The opposite side stays put.
- **Sewer drain** drops one to three monsters when the player walks within 4 m of it on the same platform. The level can't be turned until they are beaten.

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

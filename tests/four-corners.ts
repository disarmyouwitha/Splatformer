// The first, hand-made Four Corners: towers off the block grid, which several tests lean on.
import type {Course} from '../src/maps.ts';

export const fourCorners:Course={
 "name": "09 · Four Corners",
 "square": true,
 "start": {
  "x": 0,
  "y": 0
 },
 "platforms": [
  [
   -12,
   0,
   24,
   1.4
  ],
  [
   -12,
   8,
   4.8,
   8,
   "wall",
   1
  ],
  [
   7.2,
   11,
   4.8,
   11,
   "wall",
   1
  ],
  [
   7.2,
   13,
   4.8,
   13,
   "wall",
   -1
  ],
  [
   -12,
   9.5,
   4.8,
   9.5,
   "wall",
   -1
  ],
  [
   -3.2,
   1.2,
   2.8,
   0.55,
   null,
   null,
   9.4,
   3.2
  ],
  [
   -6.4,
   1.2,
   2.8,
   0.55,
   null,
   null,
   6.2,
   3.2
  ]
 ],
 "puzzles": [
  {
   "x": -9.6,
   "y": 8,
   "name": "01 / NEAR-LEFT TOWER",
   "tip": "Head left. Paint up the wall facing the center, then swim to the top."
  },
  {
   "x": -9.6,
   "y": 9.5,
   "name": "02 / FAR-LEFT TOWER",
   "tip": "From the tower top, turn the room a quarter turn and cross toward the far corner. Paint and climb the next wall."
  },
  {
   "x": 9.6,
   "y": 13,
   "name": "03 / FAR-RIGHT TOWER",
   "tip": "Turn again and cross to the tallest tower to reach the launch pad. The near-right tower is open for practice."
  }
 ],
 "enemies": []
};

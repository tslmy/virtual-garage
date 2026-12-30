// Sizes of the garage, in metres, the same as in garage/shape.py. The cars stand in it at their real size.
// x runs to the right, y up and z towards the viewer. The bays end at z = 0, the lane runs from 0 to 6.
import { bayCount } from './garage-file.js';

export const ROOM = { left: -18.3, right: 6.7, back: -5.75, front: 11.75, ceiling: 3.4 };

/** Pillars stand this far apart along the wall, five of them, the middle one of the last four bays at x = 0. */
export const PILLAR_STEP = 5.95;
export const PILLARS = [-3, -2, -1, 0, 1];

const ALL_BAYS = [-16.175, -13.575, -10.225, -7.625, -4.275, -1.675, 1.675, 4.275];

/** The middle of each bay in use, from left to right. */
export const BAYS = ALL_BAYS.slice(-bayCount);
export const FIRST_BAY = BAYS[0];
export const LAST_BAY = BAYS.at(-1);
export const BAYS_MIDDLE = (FIRST_BAY + LAST_BAY) / 2;
export const BAYS_HALF_WIDTH = (LAST_BAY - FIRST_BAY) / 2 + 1.475;

/** Where the turntable is in the lane. */
export const TURNTABLE_Z = 3.1;

/** A parked car's nose points out of its bay. */
export const NOSE_OUT = -Math.PI / 2;

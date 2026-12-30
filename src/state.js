// What is going on right now, for everything that more than one part of the page needs to know.

export const state = {
  /** Number of the car on the turntable, or -1. */
  selected: -1,
  /** True while the ceiling lights are off. */
  dark: false,
  /** What one finger on the picture is doing (see pointer.js), or null. */
  drag: null,
};

/** The turntable with the car on it. Angles are in radians. */
export const turning = {
  angle: 0,
  speed: 0,
  /** Turns slowly by itself until somebody touches it. */
  automatic: true,
  /** How steeply one looks down on the car. */
  tilt: 0,
};

/** The view swings a little after a mouse or a finger: where it is, and where it is going. */
export const sway = { x: 0, y: 0, targetX: 0, targetY: 0 };

export function endSway() {
  sway.targetX = sway.targetY = 0;
}

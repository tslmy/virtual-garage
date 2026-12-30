// Where a car stands in its bay. skills/make-car/cloth.mjs uses it, too.

/**
 * A little forward of the wheel stop, so that all noses nearly line up. Everything is along z, from the wall at the back
 * to the lane at 0. axles: where the car's axles are, in its own metres, towards its nose.
 */
export function findParkingPlace(backWall, length, axles) {
  const rearAxle = Math.min(-length * 0.3, ...axles);
  const atWheelStop = backWall + 1.02 - rearAxle; // the bumper on the wall, the stop, and half a wheel
  const noseInLine = -0.62 - length / 2;
  return { place: atWheelStop + (noseInLine - atWheelStop) * 0.6, atWheelStop };
}

// Where one can sit in a car. All places are in the car's own metres: x to its nose, y up, z to its right.
import * as THREE from 'three';

/** For screen readers and for the signs on the seats. */
export function seatNames(rowCount) {
  return [
    '驾驶座',
    '副驾驶',
    ...(rowCount > 2 ? ['中排左', '中排右'] : []),
    ...(rowCount > 1 ? ['后排左', '后排右'] : []),
  ];
}

export const rowOfSeat = (seat) => Math.floor(seat / 2);
export const isRightSeat = (seat) => seat % 2 === 1;

export function eyeOfSeat(car, seat) {
  const { x, y, z } = car.seats.rows[rowOfSeat(seat)];
  return new THREE.Vector3(x, y, isRightSeat(seat) ? z : -z);
}

/**
 * From where the eyes are follow the steering wheel, the hole in the roof and the rear window.
 * eyes: the eye of the left person in each row.
 */
export function fitSeats(car, eyes) {
  if (!eyes.length) return;
  const rows = eyes.map(({ x, y, z }) => ({ x, y, z: Math.abs(z) }));
  const { x, y, z } = rows[0];
  const rear = Math.max(rows.at(-1).x - 0.8, 0.3 - car.length / 2);
  car.seats = {
    rows,
    wheel: { center: new THREE.Vector3(x + 0.5, y - 0.37, -z), radius: 0.18 },
    doorSide: z + 0.5,
    roof: { front: x + 1.15, rear, halfWidthFront: z + 0.27, halfWidthRear: z + 0.17 },
    cutHeight: { middle: y + 0.1, front: y - 0.2, rear: y - 0.37 },
    rearWindow: { x: rear, y },
  };
}

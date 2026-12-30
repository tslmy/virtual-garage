// The way of the camera into a car, from one seat to another, and out again. In the car's own metres.
import * as THREE from 'three';
import { camera } from '../scene.js';
import { eyeOfSeat, isRightSeat, rowOfSeat } from '../car/seats.js';
import { playSeat } from '../sound.js';
import { inside } from './state.js';
import { eyePlace, lensAngle, lookRotation } from './head.js';
import { setDoor } from './seat-controls.js';

const { lerp, smoothstep } = THREE.MathUtils;
const UP = THREE.Object3D.DEFAULT_UP;
const curve = new THREE.CatmullRomCurve3([], false, 'centripetal');
const matrix = new THREE.Matrix4();

const placeOfCamera = ({ position, quaternion, fov }) => ({
  position: position.clone(),
  quaternion: quaternion.clone(),
  fov,
});

// ---------- the stops on the way ----------

/** Between the two seats of a row. */
function middleOfRow(row) {
  const { x, y } = inside.car.seats.rows[row];
  return new THREE.Vector3(x + 0.12, y - 0.03, 0);
}

/** From above, behind the open door on the seat's own side. A third row is reached from the second. */
function stopsOnTheWayIn(seat) {
  const { seats, width } = inside.car;
  const row = Math.min(rowOfSeat(seat), 1);
  const { x, y } = seats.rows[row];
  const stops = [
    [x - 0.1 - 0.2 * row, y + 0.7, width / 2 + 1],
    [x + 0.12 - 0.2 * row, y + 0.1, width / 2 + 0.45],
    [x + (row ? 0.16 : 0.34), y - 0.05, width / 2 - 0.12],
  ].map(([a, b, c]) => new THREE.Vector3(a, b, isRightSeat(seat) ? c : -c));
  if (rowOfSeat(seat) === 2) stops.push(middleOfRow(1), middleOfRow(2));
  return stops;
}

/** From row to row, by the gap in the middle. */
function stopsBetween(fromSeat, toSeat) {
  const from = rowOfSeat(fromSeat);
  const to = rowOfSeat(toSeat);
  if (from === to) return [];
  const step = Math.sign(to - from);
  const count = Math.abs(to - from) + 1;
  return Array.from({ length: count }, (_, i) => middleOfRow(from + i * step));
}

// ---------- setting off ----------

export function travelIn(door) {
  const { car, seat } = inside;
  inside.journey = {
    kind: 'in',
    seconds: 2.3,
    progress: 0,
    outside: placeOfCamera(camera),
    stops: [...stopsOnTheWayIn(seat), eyeOfSeat(car, seat)],
    /** Falls shut behind whoever gets in. */
    door,
  };
}

export function travelBetween(fromSeat, fromYaw) {
  const { car, seat, pitch, eye } = inside;
  inside.journey = {
    kind: 'between',
    seconds: rowOfSeat(fromSeat) === rowOfSeat(seat) ? 0.75 : 1.25,
    progress: 0,
    stops: [eye.clone(), ...stopsBetween(fromSeat, seat), eyeOfSeat(car, seat)],
    fromYaw,
    fromPitch: pitch,
  };
}

export function travelOut(onEnd) {
  inside.journey = {
    kind: 'out',
    seconds: 2.3,
    progress: 0,
    stops: [inside.eye.clone(), ...stopsOnTheWayIn(inside.seat).reverse()],
    onEnd,
  };
}

// ---------- on the way ----------

/** From outside one looks at the seat beyond, which the eye never passes; from inside to the front. */
function lookOnTheWay(journey, inward, outside, carRotation) {
  const { car, seat, yaw, pitch } = inside;
  const cam = inside.camera;
  const seatBeyond = eyeOfSeat(car, isRightSeat(seat) ? seat - 1 : seat + 1).applyMatrix4(
    car.model.matrixWorld,
  );
  const toSeat = new THREE.Quaternion().setFromRotationMatrix(
    matrix.lookAt(cam.position, seatBeyond, UP),
  );
  const toFront = lookRotation(yaw, pitch).premultiply(carRotation);
  const turnsToFront =
    journey.kind === 'out' ? smoothstep(inward, 0.82, 1) : smoothstep(inward, 0.5, 0.97);
  cam.quaternion
    .copy(outside.quaternion)
    .slerp(toSeat, smoothstep(inward, 0, 0.35))
    .slerp(toFront, turnsToFront);
  cam.fov = lerp(outside.fov, lensAngle(), smoothstep(inward, 0.2, 0.9));
}

function isInCar({ x, y, z }) {
  const { length, width, height } = inside.car;
  return Math.abs(z) < width / 2 - 0.05 && y < height + 0.1 && Math.abs(x) < length / 2;
}

/** Moves the inside camera along. Returns false once somebody has got out. */
export function travel(dt, carRotation) {
  const { car, journey, yaw, pitch } = inside;
  const cam = inside.camera;
  const toRoom = car.model.matrixWorld;
  journey.progress = Math.min(1, journey.progress + dt / journey.seconds);
  const way = journey.progress * journey.progress * (3 - 2 * journey.progress);
  const outside = journey.kind === 'out' ? placeOfCamera(camera) : journey.outside;

  // The car may turn meanwhile, so the way is laid anew for every picture.
  const stops = journey.stops.map((stop) => stop.clone().applyMatrix4(toRoom));
  if (journey.kind === 'in') stops.unshift(outside.position);
  if (journey.kind === 'out') stops.push(outside.position);
  else stops.at(-1).copy(eyePlace().applyMatrix4(toRoom));
  curve.points = stops;
  curve.needsUpdate = true;
  curve.getPointAt(way, cam.position);
  inside.eye.copy(cam.position).applyMatrix4(matrix.copy(toRoom).invert());
  car.eyeInside.value += (Number(isInCar(inside.eye)) - car.eyeInside.value) * 0.35;

  if (outside) {
    // Getting out is getting in, backwards.
    lookOnTheWay(journey, journey.kind === 'out' ? 1 - way : way, outside, carRotation);
  } else {
    const yawNow = lerp(journey.fromYaw, yaw, way);
    const pitchNow = lerp(journey.fromPitch, pitch, way);
    cam.quaternion.copy(lookRotation(yawNow, pitchNow)).premultiply(carRotation);
    cam.fov = lensAngle();
  }

  const isPastDoor = Math.abs(inside.eye.z) < car.seats.rows[0].z + 0.05;
  if (journey.door && journey.progress > 0.6 && isPastDoor) {
    setDoor(journey.door, 0);
    journey.door = null;
    playSeat(car, 0.7);
  }
  if (journey.progress < 1) return true;
  inside.journey = null;
  if (!journey.onEnd) return true;
  journey.onEnd();
  return false;
}

/** How much the picture still sits where it does outside, from 1 to 0. */
export function outsideShare() {
  const { journey } = inside;
  if (journey?.kind === 'in') return 1 - smoothstep(journey.progress, 0, 0.8);
  if (journey?.kind === 'out') return smoothstep(journey.progress, 0.1, 0.6);
  return 0;
}

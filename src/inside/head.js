// Where the eyes of somebody in a seat are, and which way they look. In the car's own metres.
import * as THREE from 'three';
import { inside } from './state.js';
import { eyeOfSeat, rowOfSeat } from '../car/seats.js';

const { degToRad, mapLinear, smoothstep } = THREE.MathUtils;
const UP = THREE.Object3D.DEFAULT_UP;
const ORIGIN = new THREE.Vector3();
const matrix = new THREE.Matrix4();
const room = new THREE.Box3();

/** Back seats start out looking between the front seats. */
export function straightAhead(seat) {
  if (seat < 2) return 0;
  return seat % 2 ? 0.12 : -0.12;
}

function lookDirection(yaw, pitch) {
  const flat = Math.cos(pitch);
  return new THREE.Vector3(Math.cos(yaw) * flat, Math.sin(pitch), -Math.sin(yaw) * flat);
}

export function lookRotation(yaw, pitch) {
  matrix.lookAt(ORIGIN, lookDirection(yaw, pitch), UP);
  return new THREE.Quaternion().setFromRotationMatrix(matrix);
}

/** How wide one sees, in degrees from the bottom to the top of the picture: more on upright screens. */
export function lensAngle() {
  const aspect = innerWidth / innerHeight;
  let angle = 62;
  if (aspect < 0.75) angle = 74 + Math.min(1, (0.75 - aspect) / 0.3) * 9;
  else if (aspect < 1.2) angle = mapLinear(aspect, 1.2, 0.75, 62, 74);
  return angle / inside.zoom ** 0.7;
}

/** Two fingers lean the head forward, as far as wheel, front seats, windows and roof leave room. The rest is the lens. */
function leanForward(place, eye) {
  const { rows, wheel, doorSide } = inside.car.seats;
  const row = rowOfSeat(inside.seat);
  const front = row ? rows[row - 1].x - 0.64 : wheel.center.x - 0.27;
  room.min.set(eye.x - 0.02, eye.y - 0.14, 0.22 - doorSide).min(place);
  room.max.set(front, eye.y + 0.05, doorSide - 0.22).max(place);
  place.addScaledVector(lookDirection(inside.yaw, inside.pitch), 0.55 * Math.log(inside.zoom));
  return room.clampPoint(place, place);
}

/** The head turns on the neck, so the eyes swing a little. Looking far back, one leans to the middle to see past the headrest. */
export function eyePlace() {
  const { car, seat, yaw, pitch, zoom } = inside;
  const eye = eyeOfSeat(car, seat);
  const side = Math.sign(eye.z);
  const back = smoothstep(Math.abs(yaw), degToRad(95), degToRad(160));
  const neck = 0.05;
  const towardsWindow = Math.sin(yaw) * side < 0; // there the head has little room
  const swing = Math.sin(yaw) * (towardsWindow ? 0.02 : 0.07);
  const place = new THREE.Vector3(
    eye.x - neck + neck * Math.cos(yaw) + 0.15 * back,
    eye.y - 0.03 * Math.sin(-Math.min(0, pitch)),
    eye.z - swing - side * 0.21 * back,
  );
  return zoom > 1 ? leanForward(place, eye) : place;
}
